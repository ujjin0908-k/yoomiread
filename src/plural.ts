/** "1 note", "2 notes", "1,400 chapters": a count with its word. `many` is for words that do not just take an s. */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}
