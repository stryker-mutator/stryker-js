import * as babel from '@babel/core';
import { type NodePath } from '@babel/core';
import generator from '@babel/generator';
import { normalizeWhitespaces } from '@stryker-mutator/util';
import { expect } from 'chai';

import { switchCaseMutantPlacer as sut } from '../../../src/mutant-placers/switch-case-mutant-placer.js';
import { createMutant } from '../../helpers/factories.js';
import {
  findNodePath,
  parseJS,
  parseTS,
} from '../../helpers/syntax-test-helpers.js';

const { types } = babel;

describe('switchCaseMutantPlacer', () => {
  it('should have the correct name', () => {
    expect(sut.name).eq('switchCaseMutantPlacer');
  });

  describe(sut.canPlace.name, () => {
    it('should be false on non-switch-case nodes', () => {
      [
        findNodePath(parseJS('foo + bar'), (p) => p.isBinaryExpression()),
        findNodePath(parseJS('switch(foo) { }'), (p) => p.isSwitchStatement()),
      ].forEach((node) => {
        expect(sut.canPlace(node)).false;
      });
    });

    it('should be true on a SwitchCase node', () => {
      const switchCase = findNodePath(
        parseJS('switch(foo) { case "bar": console.log("bar"); break; }'),
        (p) => p.isSwitchCase(),
      );
      expect(sut.canPlace(switchCase)).true;
    });

    (
      [
        ['let', 'let bar = 1;'],
        ['const', 'const bar = 1;'],
        ['destructured', 'const { bar } = baz;'],
        ['function', 'function bar() {}'],
        ['class', 'class bar {}'],
      ] as const
    ).forEach(([description, declaration]) => {
      it(`should be false when a ${description} declaration is used in another case`, () => {
        const switchCase = findNodePath(
          parseJS(
            `switch(foo) { case 1: ${declaration} case 2: console.log(bar); }`,
          ),
          (p) => p.isSwitchCase(),
        );
        expect(sut.canPlace(switchCase)).false;
      });
    });

    it('should be false when a declaration is used in an earlier case', () => {
      const switchCase = findNodePath<babel.types.SwitchCase>(
        parseJS(
          'switch(foo) { case 1: qux = () => bar; break; case 2: let bar = 1; qux(); }',
        ),
        (p) => p.isSwitchCase() && p.key === 1,
      );
      expect(sut.canPlace(switchCase)).false;
    });

    it('should be false when a TypeScript enum is used in another case', () => {
      const switchCase = findNodePath(
        parseTS(
          'switch(foo) { case 1: enum Bar { A } case 2: console.log(Bar.A); }',
        ),
        (p) => p.isSwitchCase(),
      );
      expect(sut.canPlace(switchCase)).false;
    });

    it('should be true when a declaration is only used in its own case', () => {
      const switchCase = findNodePath(
        parseJS(
          'switch(foo) { case 1: let bar = 1; console.log(bar); break; case 2: console.log(baz); }',
        ),
        (p) => p.isSwitchCase(),
      );
      expect(sut.canPlace(switchCase)).true;
    });

    it('should be true when a `var` declaration is used in another case', () => {
      const switchCase = findNodePath(
        parseJS(
          'switch(foo) { case 1: var bar = 1; case 2: console.log(bar); }',
        ),
        (p) => p.isSwitchCase(),
      );
      expect(sut.canPlace(switchCase)).true;
    });

    it('should be true when the declaration is nested in a block', () => {
      const switchCase = findNodePath(
        parseJS(
          'switch(foo) { case 1: { let bar = 1; } case 2: console.log(bar); }',
        ),
        (p) => p.isSwitchCase(),
      );
      expect(sut.canPlace(switchCase)).true;
    });
  });

  describe(sut.place.name, () => {
    let ast: babel.types.File;
    let switchCase: NodePath<babel.types.SwitchCase>;

    beforeEach(() => {
      ast = parseJS('switch(foo) { case "bar": console.log("bar"); break; }');
      switchCase = findNodePath(ast, (p) => p.isSwitchCase());
    });

    it('should place a mutant in the "consequent" part of a switch-case', () => {
      // Arrange
      const mutant = createMutant({
        id: '42',
        original: switchCase.node,
        replacement: types.switchCase(types.stringLiteral('bar'), []),
      });
      const appliedMutants = new Map([
        [mutant, mutant.applied(switchCase.node)],
      ]);

      // Act
      sut.place(switchCase, appliedMutants);
      const actualCode = normalizeWhitespaces(generator(ast).code);

      // Assert
      expect(actualCode).contains(
        normalizeWhitespaces(
          'switch (foo) { case "bar": if (stryMutAct_9fa48("42"))',
        ),
      );
    });

    it('should place the original code as alternative (inside `else`)', () => {
      // Arrange
      const mutant = createMutant({
        id: '42',
        original: switchCase.node,
        replacement: types.switchCase(types.stringLiteral('bar'), []),
      });
      const appliedMutants = new Map([
        [mutant, mutant.applied(switchCase.node)],
      ]);

      // Act
      sut.place(switchCase, appliedMutants);
      const actualCode = normalizeWhitespaces(generator(ast).code);

      // Assert
      expect(actualCode).matches(/else {.* console\.log\("bar"\); break; }/);
    });

    it('should add mutant coverage syntax', () => {
      // Arrange
      const mutant = createMutant({
        id: '42',
        original: switchCase.node,
        replacement: types.switchCase(types.stringLiteral('bar'), []),
      });
      const appliedMutants = new Map([
        [mutant, mutant.applied(switchCase.node)],
      ]);

      // Act
      sut.place(switchCase, appliedMutants);
      const actualCode = normalizeWhitespaces(generator(ast).code);

      // Assert
      expect(actualCode).matches(/else\s*{\s*stryCov_9fa48\("42"\)/);
    });

    it('should be able to place multiple mutants', () => {
      // Arrange
      const mutants = [
        createMutant({
          id: '42',
          original: switchCase.node,
          replacement: types.switchCase(types.stringLiteral('bar'), []),
        }),
        createMutant({
          id: '156',
          original: switchCase.node,
          replacement: types.switchCase(types.stringLiteral('bar'), [
            types.expressionStatement(
              types.callExpression(types.identifier('foo'), []),
            ),
          ]),
        }),
      ];
      const appliedMutants = new Map([
        [mutants[0], mutants[0].applied(switchCase.node)],
        [mutants[1], mutants[1].applied(switchCase.node)],
      ]);

      // Act
      sut.place(switchCase, appliedMutants);
      const actualCode = normalizeWhitespaces(generator(ast).code);

      // Assert
      expect(actualCode).contains(
        normalizeWhitespaces(`if (stryMutAct_9fa48("156")) {
            foo();
            } else if (stryMutAct_9fa48("42")) {}
            else {
              stryCov_9fa48("42", "156")`),
      );
    });
  });
});
