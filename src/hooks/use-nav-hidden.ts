'use client'

import { useEffect, useState } from 'react'

/** How far the page must scroll, in px, before the bar reacts. Stops jitter. */
const SCROLL_STEP = 8
/** Near the top, the bar always shows. */
const TOP_ZONE = 24

const isTextField = (el: Element | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    (el.tagName === 'INPUT' &&
      !['checkbox', 'radio', 'button', 'submit', 'range', 'file'].includes((el as HTMLInputElement).type)))

/**
 * Tells the phone bottom bar when to move out of the way.
 *
 * - The member scrolls down: hide, so the content gets the full height.
 * - The member scrolls up, or is at the top: show.
 * - A text field has focus: hide. The keyboard is open then, and on iOS a bar
 *   fixed to the bottom can sit over the keyboard or jump.
 */
export function useNavHidden(): boolean {
  const [scrolledAway, setScrolledAway] = useState(false)
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    let lastY = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (y < TOP_ZONE) {
        setScrolledAway(false)
      } else if (Math.abs(y - lastY) >= SCROLL_STEP) {
        setScrolledAway(y > lastY)
      } else {
        return
      }
      lastY = y
    }
    const onFocusIn = (e: FocusEvent) => setTyping(isTextField(e.target as Element | null))
    const onFocusOut = () => setTyping(false)

    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])

  return scrolledAway || typing
}
