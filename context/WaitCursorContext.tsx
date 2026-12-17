'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import UfoWaitCursor from '@/components/UfoWaitCursor'

// Counts how many screens/components are currently loading so the UFO cursor
// stays up until all of them finish. Pages opt in with useWaitCursor(loading).
interface WaitCursorValue {
  begin: () => void
  end: () => void
}

const WaitCursorContext = createContext<WaitCursorValue | null>(null)

export function WaitCursorProvider({ children }: { children: React.ReactNode }) {
  const [count, setCount] = useState(0)
  const begin = useCallback(() => setCount(c => c + 1), [])
  const end = useCallback(() => setCount(c => Math.max(0, c - 1)), [])
  const value = useMemo(() => ({ begin, end }), [begin, end])

  return (
    <WaitCursorContext.Provider value={value}>
      {children}
      <UfoWaitCursor active={count > 0} />
    </WaitCursorContext.Provider>
  )
}

/** Shows the UFO wait cursor for as long as `active` is true. */
export function useWaitCursor(active: boolean) {
  const ctx = useContext(WaitCursorContext)
  useEffect(() => {
    if (!ctx || !active) return
    ctx.begin()
    return () => ctx.end()
  }, [active, ctx])
}
