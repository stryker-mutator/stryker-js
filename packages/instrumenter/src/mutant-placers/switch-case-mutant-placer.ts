import * as babel from '@babel/core';
import { type types } from '@babel/core';

import {
  mutantTestExpression,
  mutationCoverageSequenceExpression,
} from '../util/index.js';

import { MutantPlacer } from './mutant-placer.js';

const { types: t } = babel;

/**
 * Places the mutants with consequent of a SwitchCase node. Uses an if-statement to do so.
 * @example
 *  case 'foo':
 *    if (stryMutAct_9fa48(0)) {} else {
 *      stryCov_9fa48(0);
 *      console.log('bar');
 *      break;
 *   }
 *
 * The if-statement moves the consequent into a block of its own. That is not
 * possible when the switch case declares a binding that another case of the
 * same switch statement uses, because all cases share one lexical scope. Such
 * a case is not placeable here; its mutants are placed on the switch statement instead.
 * @example
 *  case 'foo':
 *    let bar = 1; // moving this into a block would hide `bar` from the next case
 *  case 'baz':
 *    return bar;
 */
export const switchCaseMutantPlacer: MutantPlacer<types.SwitchCase> = {
  name: 'switchCaseMutantPlacer',
  canPlace(path) {
    return path.isSwitchCase() && !declaresBindingUsedInOtherCase(path);
  },
  place(path, appliedMutants) {
    let consequence: types.Statement = babel.types.blockStatement([
      babel.types.expressionStatement(
        mutationCoverageSequenceExpression(appliedMutants.keys()),
      ),
      ...path.node.consequent,
    ]);
    for (const [mutant, appliedMutant] of appliedMutants) {
      consequence = babel.types.ifStatement(
        mutantTestExpression(mutant.id),
        babel.types.blockStatement(appliedMutant.consequent),
        consequence,
      );
    }
    path.replaceWith(babel.types.switchCase(path.node.test, [consequence]));
  },
};

function declaresBindingUsedInOtherCase(
  path: babel.NodePath<types.SwitchCase>,
): boolean {
  const declaredNames = lexicallyDeclaredNames(path.node);
  return (
    declaredNames.size > 0 &&
    path.parentPath.isSwitchStatement() &&
    path.parentPath.node.cases.some(
      (switchCase) =>
        switchCase !== path.node && usesAnyName(switchCase, declaredNames),
    )
  );
}

/**
 * Collects the names that are declared directly in the consequent of a switch case and are scoped to the switch statement.
 * `var` declarations are scoped to the function, so they are not affected by an additional block.
 */
function lexicallyDeclaredNames(switchCase: types.SwitchCase): Set<string> {
  const names = new Set<string>();
  for (const statement of switchCase.consequent) {
    if (
      t.isDeclaration(statement) &&
      !(t.isVariableDeclaration(statement) && statement.kind === 'var')
    ) {
      Object.keys(t.getBindingIdentifiers(statement)).forEach((name) =>
        names.add(name),
      );
      // Declarations that `getBindingIdentifiers` doesn't know about, like a TypeScript enum
      if ('id' in statement && t.isIdentifier(statement.id)) {
        names.add(statement.id.name);
      }
    }
  }
  return names;
}

/**
 * Determines whether or not one of the names occurs in a node.
 * This errs on the side of caution: an unrelated identifier with the same name also counts.
 */
function usesAnyName(node: types.Node, names: Set<string>): boolean {
  let found = false;
  t.traverseFast(node, (child) => {
    if (
      (t.isIdentifier(child) || t.isJSXIdentifier(child)) &&
      names.has(child.name)
    ) {
      found = true;
      return t.traverseFast.stop;
    }
    return undefined;
  });
  return found;
}
