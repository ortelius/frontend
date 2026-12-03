'use client'

import Dashboard from '@/components/Dashboard'
import { useHideSidebarToggle } from '@/context/SidebarContext'

export default function Home() {
  // This page has no sidebar, so hide the header's sidebar toggle button too.
  useHideSidebarToggle(true)

  return (
    <>
      {/* Dashboard manages its own full-height container and internal scrolling. */}
      <Dashboard />
    </>
  )
}
