'use client'

// Endpoints and post-deployment figures belong to My Software and My Products only.
// Reports and detail screens are shared with Discover Software, so this remembers
// which of the two the person came from.

import React, { createContext, Suspense, useContext, useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useMember } from '@/lib/useMember'

type Section = 'mine' | 'discover'
const STORAGE_KEY = 'ortelius_section'

const DiscoverContext = createContext(false)

// The section a URL states, or null for a screen that both sections share.
function sectionOf (pathname: string, params: URLSearchParams): Section | null {
  // Not all=1: that only widens a report's scope, and My Software uses it too.
  const outside = params.get('from') === 'discover'
  if (pathname === '/') return params.get('view') === 'discover' ? 'discover' : 'mine'
  if (pathname === '/organization') return outside ? 'discover' : 'mine'
  if (pathname === '/products' || pathname === '/collections' || pathname === '/suggested-organizations' || params.has('product')) return 'mine'
  return outside ? 'discover' : null
}

function SectionTracker ({ onSection }: { onSection: (s: Section) => void }) {
  const pathname = usePathname()
  const params = useSearchParams()

  useEffect(() => {
    let section = sectionOf(pathname, params)
    try {
      if (section) sessionStorage.setItem(STORAGE_KEY, section)
      // A reload of a shared screen keeps the section it was opened from.
      else section = sessionStorage.getItem(STORAGE_KEY) as Section | null
    } catch {}
    if (section) onSection(section)
  }, [pathname, params, onSection])

  return null
}

export function DeploymentsProvider ({ children }: { children: React.ReactNode }) {
  const [section, setSection] = useState<Section>('mine')
  return (
    <DiscoverContext.Provider value={section === 'discover'}>
      <Suspense fallback={null}>
        <SectionTracker onSection={setSection} />
      </Suspense>
      {children}
    </DiscoverContext.Provider>
  )
}

/** Whether the current screen was reached through Discover Software. */
export function useInDiscover () {
  return useContext(DiscoverContext)
}

/** Whether to show endpoints and post-deployment figures. */
export function useShowDeployments () {
  const inDiscover = useInDiscover()
  const { isMember } = useMember()
  return isMember && !inDiscover
}
