'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// The CVE metrics have their own screen.
export default function DashboardRedirect () {
  const router = useRouter()
  useEffect(() => { router.replace('/cve-metrics') }, [router])
  return null
}