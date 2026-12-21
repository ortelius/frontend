'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// The CVE metrics now live at the bottom of the Post-Deployment CVE Exposure report.
export default function DashboardRedirect () {
  const router = useRouter()
  useEffect(() => { router.replace('/post-deployment') }, [router])
  return null
}