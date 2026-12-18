// Inspired by https://lit.dev/docs/releases/upgrade/#add-accessor-to-decorated-fields
export class MyElement {
  @property()
  accessor myProperty = 'initial value';
}

function property() {
  return (_target: unknown, _context: unknown) => {};
}
