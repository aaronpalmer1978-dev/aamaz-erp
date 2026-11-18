export type AbortableRequest = {
  readonly signal: AbortSignal
  isActive: () => boolean
  cancel: () => void
  fetch: typeof fetch
}

export function createAbortableRequest(fetcher: typeof fetch = fetch): AbortableRequest {
  const controller = new AbortController()
  let active = true

  return {
    signal: controller.signal,
    isActive: () => active,
    cancel: () => {
      active = false
      controller.abort()
    },
    fetch: (input, init) => fetcher(input, { ...init, signal: controller.signal }),
  }
}
