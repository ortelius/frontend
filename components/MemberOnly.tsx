'use client'

// Sends signed-out visitors to Discover Software.

import React, { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useMember } from '@/lib/useMember'
import { useWaitCursor } from '@/context/WaitCursorContext'

export default function MemberOnly ({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { isMember, isLoading } = useMember()
  useWaitCursor(isLoading)

  useEffect(() => {
    if (!isLoading && !isMember) router.replace('/?view=discover')
  }, [isLoading, isMember, router])

  return isMember ? <>{children}</> : <p role="status" className="p-6 text-sm text-brand-muted">Beaming up…</p>
}
