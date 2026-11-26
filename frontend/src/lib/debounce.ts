export type DebounceTimer = {
  setTimeout: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>
  clearTimeout: (handle: ReturnType<typeof setTimeout>) => void
}

const browserTimer: DebounceTimer = {
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: handle => clearTimeout(handle),
}

export function scheduleDebouncedValue<T>(
  value: T,
  delayMs: number,
  publish: (value: T) => void,
  timer: DebounceTimer = browserTimer,
): () => void {
  const handle = timer.setTimeout(() => publish(value), delayMs)
  return () => timer.clearTimeout(handle)
}
