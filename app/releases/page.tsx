'use client'

import React, { Suspense, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import ProductBackLink from '@/components/ProductBackLink'
import OrgBackLink from '@/components/OrgBackLink'
import ReportNav from '@/components/ReportNav'
import SearchResults from '@/components/SearchResults'
import { useShowDeployments } from '@/context/DeploymentsContext'
import { useReportScope } from '@/lib/reportScope'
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
  const showDeployments = useShowDeployments()
  const groupBy: 'release' | 'endpoint' =
    showDeployments && searchParams.get('group') === 'endpoint' ? 'endpoint' : 'release'

  // ?product=<key> limits the screen to that product's components.
  const scope = useReportScope()
  const { productKey } = scope
  const product = useMemo(
    () => scope.names && { name: scope.label, components: scope.names },
    [scope]
  )

  const handleGroupByChange = (group: 'release' | 'endpoint') => {
    if (group === groupBy) return
    const params = new URLSearchParams(searchParams.toString())
    if (group === 'endpoint') params.set('group', 'endpoint')
    else params.delete('group')
    const qs = params.toString()
    router.replace(qs ? `/releases?${qs}` : '/releases', { scroll: false })
  }

  const results = (
    <SearchResults
      query={query}
      category={groupBy === 'release' ? 'all' : 'image'}
      filters={NO_FILTERS}
      groupBy={groupBy}
      // Without endpoints there is nothing to group by.
      onGroupByChange={showDeployments ? handleGroupByChange : undefined}
      product={product}
    />
  )
  if (!productKey) {
    return (
      <div className="flex flex-col flex-1 min-w-0 overflow-y-auto bg-brand-bg">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-4">
          <OrgBackLink org={scope.org} />
          <ReportNav current="/releases" org={scope.org} />
        </div>
        {results}
      </div>
    )
  }

  // Never fall back to the unfiltered list while the product is unavailable.
  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-y-auto bg-brand-bg">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-4">
        <ProductBackLink productKey={productKey} />
        <ReportNav current="/releases" productKey={productKey} />
      </div>
      {scope.ready ? results : <p role="status" className="px-6 py-6 text-sm text-brand-muted">{scope.message}</p>}
    </div>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Beaming up published releases and deployments...</div>}>
      <ReleasesAndDeploymentsContent />
    </Suspense>
  )
}
