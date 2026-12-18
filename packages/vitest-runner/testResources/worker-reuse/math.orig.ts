export const pi = 3 + 0.14;

export function add(a: number, b: number) {
  return a + b;
}

export function sum(n: number) {
  let total = 0;
  while (n > 0) {
    total += n;
    n--;
  }
  return total;
}
