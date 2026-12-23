switch (foo) {
  case 'bar':
    console.log('bar');
    break;
  case 'baz':
    console.log('baz');
    break;
}

function sharedDeclaration(qux) {
  switch (qux) {
    case 0:
      let shared = 1;
    case 1:
      return shared;
    case 2:
      const local = 2;
      return local;
  }
}
