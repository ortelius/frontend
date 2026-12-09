'use client'

import React, { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import SearchResults from '@/components/SearchResults'
import { useHideSidebarToggle } from '@/context/SidebarContext'

// This screen has no sidebar, so there are no sidebar filters to apply.
const NO_FILTERS = {
  vulnerabilityScore: [] as string[],
  openssfScore: [] as string[],
  name: '',
  status: [] as string[],
  environment: [] as string[],
  endpointType: [] as string[],
  packageFilter: '',
  searchCVE: '',
}

function ReleasesAndDeploymentsContent() {
  useHideSidebarToggle(true)

  const router = useRouter()
  const searchParams = useSearchParams()
  const query = searchParams.get('q') || ''

  // The Group by toggle lives in the URL (?group=endpoint) so a detail page's
  // breadcrumb, a bookmark or a shared link returns to the same view.
  const groupBy: 'release' | 'endpoint' =
    searchParams.get('group') === 'endpoint' ? 'endpoint' : 'release'

  const handleGroupByChange = (group: 'release' | 'endpoint') => {
    if (group === groupBy) return
    const params = new URLSearchParams(searchParams.toString())
    if (group === 'endpoint') params.set('group', 'endpoint')
    else params.delete('group')
    const qs = params.toString()
    router.replace(qs ? `/releases?${qs}` : '/releases', { scroll: false })
  }

  return (
    <SearchResults
      query={query}
      category={groupBy === 'release' ? 'all' : 'image'}
      filters={NO_FILTERS}
      groupBy={groupBy}
      onGroupByChange={handleGroupByChange}
    />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Loading published releases and deployments...</div>}>
      <ReleasesAndDeploymentsContent />
    </Suspense>
  )
}
