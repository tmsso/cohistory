import { useEffect, useState } from 'react'

/**
 * Keeps the last non-null value mounted for `ms` after it goes null, so it can
 * play an exit animation. Returns the value to render and whether it is leaving.
 */
export function usePresence<T>(value: T | null, ms: number): { shown: T | null; leaving: boolean } {
  const [kept, setKept] = useState(value)
  if (value !== null && value !== kept) setKept(value)

  useEffect(() => {
    if (value !== null) return
    const timer = setTimeout(() => setKept(null), ms)
    return () => clearTimeout(timer)
  }, [value, ms])

  return { shown: value ?? kept, leaving: value === null && kept !== null }
}
