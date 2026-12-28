'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'

interface SidebarContextType {
  isExpanded: boolean // Reverted to isExpanded to match your types
  toggleSidebar: () => void
  /** True while the current page has no sidebar, so the header can hide its toggle button. */
  sidebarToggleHidden: boolean
  setSidebarToggleHidden: (hidden: boolean) => void
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined)

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  // Default to true (expanded)
  const [isExpanded, setIsExpanded] = useState(true)
  const [sidebarToggleHidden, setSidebarToggleHidden] = useState(false)

  // Initialize from localStorage on mount
  useEffect(() => {
    const storedState = localStorage.getItem('ortelius_sidebar_collapsed')
    // If stored state says "collapsed", set expanded to false. Phone-width
    // screens always start collapsed, so the sidebar does not cover the page.
    if (storedState === 'true' || window.matchMedia('(max-width: 767px)').matches) {
      setIsExpanded(false)
    }
  }, [])

  const toggleSidebar = () => {
    setIsExpanded((prev) => {
      const newState = !prev
      // Store "collapsed=true" if we are closing it (newState is false)
      localStorage.setItem('ortelius_sidebar_collapsed', String(!newState))
      return newState
    })
  }

  return (
    <SidebarContext.Provider value={{ isExpanded, toggleSidebar, sidebarToggleHidden, setSidebarToggleHidden }}>
      {children}
    </SidebarContext.Provider>
  )
}

export const useSidebar = () => {
  const context = useContext(SidebarContext)
  if (!context) throw new Error('useSidebar must be used within a SidebarProvider')
  return context
}

/**
 * Call from a page that renders no sidebar (or only sometimes) so the header
 * hides the sidebar toggle while it applies. Resets automatically on unmount.
 */
export function useHideSidebarToggle(hidden: boolean) {
  const { setSidebarToggleHidden } = useSidebar()
  useEffect(() => {
    setSidebarToggleHidden(hidden)
    return () => setSidebarToggleHidden(false)
  }, [hidden, setSidebarToggleHidden])
}
