import { expect } from 'chai';

import { TSAst, AstFormat } from '../../../src/syntax/index.js';
import { parseTS, parseTsx } from '../../../src/parsers/ts-parser.js';
import {
  expectAst,
  AstExpectation,
} from '../../helpers/syntax-test-helpers.js';
import { createParserOptions } from '../../helpers/factories.js';

describe(parseTS.name, () => {
  it('should be able to parse simple typescript', async () => {
    const expected: Omit<TSAst, 'root'> = {
      format: AstFormat.TS,
      originFileName: 'foo.ts',
      rawContent: 'var foo: string = "bar";',
    };
    const { format, originFileName, root, rawContent } = await parseTS(
      expected.rawContent,
      expected.originFileName,
      createParserOptions({ legacyDecorators: true }),
    );
    expect(format).eq(expected.format);
    expect(rawContent).eq(expected.rawContent);
    expect(originFileName).eq(expected.originFileName);
    expectAst(root, (p) => p.isTSTypeAnnotation());
  });

  it('should parse a .ts file as typescript instead of tsx', async () => {
    // This is invalid in TSX, but valid in TS
    const { format, root } = await parseTS(
      'const a = <T>() => {};',
      'file.ts',
      createParserOptions({ legacyDecorators: true }),
    );
    expect(format).eq(AstFormat.TS);
    expectAst(root, (p) => p.isArrowFunctionExpression());
  });

  it('should allow for experimentalDecorators', async () => {
    await arrangeAndAssert(
      "@Component({ selector: 'auto-complete'}) class A {}",
      (t) => t.isDecorator(),
    );
  });

  it('should allow for private fields', async () => {
    await arrangeAndAssert(
      'class A { #foo; get foo() { return this.#foo; }}',
      (t) => t.isPrivateName() && t.node.id.name === 'foo',
    );
  });

  describe('decorators option', () => {
    const autoAccessorSource = 'class A { @observable accessor foo = 1; }';

    it('should reject TC39 stage-3 auto-accessors by default (legacy decorators)', async () => {
      await expect(
        parseTS(
          autoAccessorSource,
          'test.ts',
          createParserOptions({ legacyDecorators: true }),
        ),
      ).to.be.rejectedWith(/decoratorAutoAccessors/);
    });

    it('should allow TC39 stage-3 auto-accessors when configured with decorators version 2023-11', async () => {
      const { root } = await parseTS(
        autoAccessorSource,
        'test.ts',
        createParserOptions({ legacyDecorators: false }),
      );
      expectAst(
        root,
        (t) =>
          t.isClassAccessorProperty() &&
          t.node.key.type === 'Identifier' &&
          t.node.key.name === 'foo',
      );
    });
  });

  async function arrangeAndAssert(
    input: string,
    expectation: AstExpectation,
    fileName = 'test.ts',
  ) {
    const { root } = await parseTS(
      input,
      fileName,
      createParserOptions({ legacyDecorators: true }),
    );
    expectAst(root, expectation);
  }
});

describe(parseTsx.name, () => {
  it('should allow jsx if extension is tsx', async () => {
    await arrangeAndAssert(
      `class MyComponent extends React.Component<Props, {}> {
        render() {
          return <span>{this.props.foo}</span>
        }
      }
      
      <MyComponent foo="bar" />; // ok`,
      (t) => t.isJSXElement(),
      'test.tsx',
    );
  });

  async function arrangeAndAssert(
    input: string,
    expectation: AstExpectation,
    fileName = 'test.ts',
  ) {
    const { root } = await parseTsx(
      input,
      fileName,
      createParserOptions({ legacyDecorators: true }),
    );
    expectAst(root, expectation);
  }
});
