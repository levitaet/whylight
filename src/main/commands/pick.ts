/** Copies only the allowed keys. Input comes from IPC, where types aren't enforced. */
export function pick<T extends object, K extends keyof T>(
  source: T,
  allowed: readonly K[]
): Pick<T, K> {
  const picked = {} as Pick<T, K>
  for (const key of allowed) {
    if (Object.hasOwn(source, key)) picked[key] = source[key]
  }
  return picked
}
