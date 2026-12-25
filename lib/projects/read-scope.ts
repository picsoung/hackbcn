/** Create a lazy, single-flight reader for one request/render only.
 * Do not keep a reader in module scope or across a write/privacy change.
 * A rejected read stays rejected in this scope (fail closed).
 */
export function createRequestReader<T>(read: () => Promise<T>) {
  let value: Promise<T> | undefined
  return () => (value ??= Promise.resolve().then(read))
}
