import { File, type NodePath, type types } from '@babel/core';
import traverse from '@babel/traverse';

import {
  isImportDeclaration,
  isTypeNode,
  locationIncluded,
  locationOverlaps,
  placeHeaderIfNeeded,
  type SourceLocationInFile,
} from '../util/syntax-helpers.js';
import { ScriptFormat } from '../syntax/index.js';
import {
  allMutantPlacers,
  MutantPlacer,
  throwPlacementError,
} from '../mutant-placers/index.js';
import { Mutable, Mutant } from '../mutant.js';
import { allMutators, type NodeMutator } from '../mutators/index.js';

import { DirectiveBookkeeper } from './directive-bookkeeper.js';
import { IgnorerBookkeeper } from './ignorer-bookkeeper.js';

import { AstTransformer } from './index.js';

interface MutantsPlacement<TNode extends types.Node> {
  appliedMutants: Map<Mutant, TNode>;
  placer: MutantPlacer<TNode>;
}

type PlacementMap = Map<types.Node, MutantsPlacement<types.Node>>;

export const transformBabel: AstTransformer<ScriptFormat> = (
  { root, originFileName, rawContent, offset },
  mutantCollector,
  { options, mutateDescription, logger, isExpressionContext },
  mutators = allMutators,
  mutantPlacers = allMutantPlacers,
) => {
  // Wrap the AST in a `new File`, so `nodePath.buildCodeFrameError` works
  // https://github.com/babel/babel/issues/11889
  // The File constructor only reads `filename` (and `highlightCode`) from the
  // options at runtime, but since Babel 8 its type requires a fully resolved
  // options object, hence the cast.
  const file = new File(
    { filename: originFileName } as unknown as ConstructorParameters<
      typeof File
    >[0],
    { code: rawContent, ast: root, inputMap: null },
  );

  // Create a placementMap for the mutation switching bookkeeping
  const placementMap: PlacementMap = new Map();

  // Create the bookkeeper responsible for the // Stryker ... directives
  const directiveBookkeeper = new DirectiveBookkeeper(
    logger,
    mutators,
    originFileName,
  );

  // The ignorer bookkeeper is responsible for keeping track of the ignored node and the reason why it is ignored
  const ignorerBookkeeper = new IgnorerBookkeeper(options.ignorers);

  // Mutant-filter bookkeeping. When no mutator declares a `filter` we bypass
  // all of this and traversal cost matches the unfiltered case.
  const mutatorsByName = new Map(mutators.map((m) => [m.name, m] as const));
  const hasAnyMutatorFilter = mutators.some((mutator) => mutator.filter);
  // Stack of `mutantCollector.mutants.length` captured on enter. The slice
  // [subtreeStart, mutants.length) on exit yields every mutant collected in
  // the subtree in O(1) — no need to re-traverse descendants.
  const subtreeMutantStartStack: number[] = [];

  // Now start the actual traversing of the AST
  //
  // On the way down:
  // * Treat the tree as immutable.
  // * Identify the nodes that can be used to place mutants on in the placement map.
  // * Generate the mutants on each node.
  //    * When a node generated mutants, do a short walk back up and register them in the placement map
  //    * Call the `applied` method using the placement node, that way the mutant will capture the AST with mutation all the way to the placement node
  //
  // On the way up:
  // * If this node has mutants in the placementMap, place them in the AST.
  //

  traverse(file.ast, {
    enter(path: NodePath) {
      if (hasAnyMutatorFilter) {
        subtreeMutantStartStack.push(mutantCollector.mutants.length);
      }
      directiveBookkeeper.processStrykerDirectives(path.node);
      if (shouldSkip(path)) {
        path.skip();
      } else {
        ignorerBookkeeper.enterNode(path);
        addToPlacementMapIfPossible(path);
        if (shouldMutate(path)) {
          const mutantsToPlace = collectMutants(path);
          if (mutantsToPlace.length) {
            registerInPlacementMap(path, mutantsToPlace);
          }
        }
      }
    },
    exit(path: NodePath) {
      if (hasAnyMutatorFilter) {
        applyMutantFilters(path, subtreeMutantStartStack.pop()!);
      }
      placeMutantsIfNeeded(path);
      ignorerBookkeeper.leaveNode(path);
    },
  });

  placeHeaderIfNeeded(mutantCollector, originFileName, options, root);

  /**
   * Apply mutator filters on exit. Only mutators that (a) declare a `filter`
   * and (b) produced a mutant on this exact node are considered. The
   * `mutantsInScope` passed to the filter is every mutant collected for this
   * node and its descendants (the slice since this node was entered).
   */
  function applyMutantFilters(path: NodePath, subtreeStart: number) {
    // Identify mutators-with-filter that produced a mutant on this exact node
    // by scanning only the subtree slice (not the full collector).
    let filteringMutators: Set<NodeMutator> | undefined;
    for (let i = subtreeStart; i < mutantCollector.mutants.length; i++) {
      const mutant = mutantCollector.mutants[i];
      if (mutant.original === path.node) {
        const mutator = mutatorsByName.get(mutant.mutatorName);
        if (mutator?.filter) {
          (filteringMutators ??= new Set()).add(mutator);
        }
      }
    }
    if (!filteringMutators) {
      return;
    }
    const mutantsInScope = mutantCollector.mutants
      .slice(subtreeStart)
      .filter((m) => !m.ignoreReason);
    for (const mutator of filteringMutators) {
      if (!mutator.filter!(mutantsInScope)) {
        const mutantsToFilterOut = mutantsInScope.filter(
          (mutant) =>
            mutant.ignoreReason === undefined &&
            mutant.mutatorName === mutator.name &&
            mutant.original === path.node,
        );
        removeFromPlacementMap(mutantsToFilterOut);
        mutantCollector.remove(mutantsToFilterOut);
      }
    }
  }

  /**
   *  If mutants were collected, be sure to register them in the placement map.
   */
  function registerInPlacementMap(path: NodePath, mutantsToPlace: Mutant[]) {
    const placementPath = path.find((ancestor) =>
      placementMap.has(ancestor.node),
    );
    if (placementPath) {
      const { appliedMutants } = placementMap.get(placementPath.node)!;
      mutantsToPlace.forEach((mutant) =>
        appliedMutants.set(mutant, mutant.applied(placementPath.node)),
      );
    } else {
      throw new Error(
        `Mutants cannot be placed. This shouldn't happen! Unplaced mutants: ${JSON.stringify(mutantsToPlace, null, 2)}`,
      );
    }
  }

  /**
   * If this node can be used to place mutants on, add to the placement map
   */
  function addToPlacementMapIfPossible(path: NodePath) {
    const placer = mutantPlacers.find((p) => p.canPlace(path));
    if (placer) {
      placementMap.set(path.node, { appliedMutants: new Map(), placer });
    }
  }

  function removeFromPlacementMap(mutantsToRemove: Mutant[]) {
    for (const mutantToRemove of mutantsToRemove) {
      for (const [, placementMapEntry] of placementMap) {
        placementMapEntry.appliedMutants.delete(mutantToRemove);
      }
    }
  }

  /**
   * Don't traverse import declarations, decorators and nodes that don't have overlap with the selected mutation ranges
   */
  function shouldSkip(path: NodePath) {
    return (
      isTypeNode(path) ||
      isImportDeclaration(path) ||
      path.isDecorator() ||
      !mutateDescription ||
      (Array.isArray(mutateDescription) &&
        mutateDescription.every(
          (range) => !locationOverlaps(range, toFileLocation(path.node.loc!)),
        ))
    );
  }

  function shouldMutate(path: NodePath) {
    return (
      mutateDescription === true ||
      (Array.isArray(mutateDescription) &&
        mutateDescription.some((range) =>
          locationIncluded(range, toFileLocation(path.node.loc!)),
        ))
    );
  }

  /**
   * Scripts embedded in html, vue or svelte files are parsed separately, so their node locations
   * are relative to the start of the script. Translate them to locations in the file, so they can
   * be compared with the mutate ranges (babel line numbers: 1-based lines, 0-based columns).
   */
  function toFileLocation(loc: SourceLocationInFile): SourceLocationInFile {
    if (!offset) {
      return loc;
    }
    const toFilePosition = ({
      line,
      column,
    }: SourceLocationInFile['start']) => ({
      line: line + offset.line,
      column: column + (line === 1 ? offset.column : 0),
    });
    return { start: toFilePosition(loc.start), end: toFilePosition(loc.end) };
  }

  /**
   * Place mutants that are assigned to the current node path (on exit)
   */
  function placeMutantsIfNeeded(path: NodePath) {
    const mutantsPlacement = placementMap.get(path.node);
    try {
      if (mutantsPlacement?.appliedMutants.size) {
        mutantsPlacement.placer.place(path, mutantsPlacement.appliedMutants);
        path.skip();
      }
    } catch (error) {
      if (mutantsPlacement) {
        throwPlacementError(
          error as Error,
          path,
          mutantsPlacement.placer,
          [...mutantsPlacement.appliedMutants.keys()],
          originFileName,
        );
      }
    } finally {
      // Done with this node, apply cleanup
      placementMap.delete(path.node);
    }
  }

  /**
   * Collect the mutants for the current node and return the non-ignored.
   */
  function collectMutants(path: NodePath) {
    return [...mutate(path)]
      .map((mutable) =>
        mutantCollector.collect(originFileName, path.node, mutable, offset),
      )
      .filter((mutant) => !mutant.ignoreReason);
  }

  /**
   * Generate mutants for the current node.
   */
  function* mutate(node: NodePath): Iterable<Mutable> {
    for (const mutator of mutators) {
      for (const replacement of mutator.mutate(node, { isExpressionContext })) {
        yield {
          replacement,
          mutatorName: mutator.name,
          ignoreReason:
            directiveBookkeeper.findIgnoreReason(
              node.node.loc!.start.line,
              mutator.name,
            ) ??
            findExcludedMutatorIgnoreReason(mutator.name) ??
            ignorerBookkeeper.currentIgnoreMessage,
        };
      }
    }

    function findExcludedMutatorIgnoreReason(
      mutatorName: string,
    ): string | undefined {
      if (options.excludedMutations.includes(mutatorName)) {
        return `Ignored because of excluded mutation "${mutatorName}"`;
      } else {
        return undefined;
      }
    }
  }
};
