import { useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

export function getDialogTabWrapTarget<T>(
  focusableElements: readonly T[],
  activeElement: T | null,
  backwards: boolean,
): T | null {
  if (focusableElements.length === 0) return null

  const activeIndex = activeElement === null ? -1 : focusableElements.indexOf(activeElement)
  const lastIndex = focusableElements.length - 1

  if (activeIndex < 0) return backwards ? focusableElements[lastIndex] : focusableElements[0]
  if (backwards && activeIndex === 0) return focusableElements[lastIndex]
  if (!backwards && activeIndex === lastIndex) return focusableElements[0]
  return null
}

export function useAccessibleDialog(isOpen: boolean, onClose: () => void) {
  const dialogRef = useRef<HTMLElement | null>(null)
  const initialFocusRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return

    const restoreTarget = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const dialog = dialogRef.current
    if (initialFocusRef.current) initialFocusRef.current.focus()
    else dialog?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return

      const focusableElements = Array.from(
        dialog?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
      ).filter(element => (
        !element.hidden
        && element.getAttribute('aria-hidden') !== 'true'
        && element.getClientRects().length > 0
      ))
      const target = getDialogTabWrapTarget(
        focusableElements,
        document.activeElement instanceof HTMLElement ? document.activeElement : null,
        event.shiftKey,
      )

      if (target) {
        event.preventDefault()
        target.focus()
      } else if (focusableElements.length === 0) {
        event.preventDefault()
        dialog?.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (restoreTarget?.isConnected) restoreTarget.focus()
    }
  }, [isOpen])

  return { dialogRef, initialFocusRef }
}
