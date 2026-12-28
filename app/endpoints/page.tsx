'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

// Deployment Endpoints now lives on the combined Published Releases and
// Deployments screen. Old links and bookmarks land here and are forwarded to
// the endpoint view of that screen.
function EndpointsRedirect() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('group', 'endpoint')
    router.replace(`/releases?${params.toString()}`)
  }, [router, searchParams])

  return <div className="p-6 text-gray-600">Beaming up deployment endpoints...</div>
}

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Beaming up deployment endpoints...</div>}>
      <EndpointsRedirect />
    </Suspense>
  )
}
