'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useShowDeployments } from '@/context/DeploymentsContext'
import PostDeploymentLink from '@/components/PostDeploymentLink'
import { fetchOrgComponents, fetchProduct, type ProductRelease } from '@/lib/products'

const BUTTON = 'rounded-md bg-brand-nav px-4 py-2 text-sm font-semibold text-white! hover:opacity-90'

export const anyDeployed = (releases: ProductRelease[]) => releases.some(r => (r.synced_endpoint_count ?? 0) > 0)

const REPORTS = [
  { path: '/releases', label: 'Published Releases and Deployments' },
  { path: '/post-deployment', label: 'Post-Deployment CVE Exposure' },
  { path: '/cve-metrics', label: 'CVE Metrics' }
]

// Buttons to the other two reports, keeping the product scope. The organization
// scope is the selected organization, so it needs no parameter.
export default function ReportNav ({ current, productKey, org }: { current: string, productKey?: string | null, org?: string }) {
  const query = productKey ? `?product=${encodeURIComponent(productKey)}` : ''
  const [deployed, setDeployed] = useState(true)
  const showDeployments = useShowDeployments()

  useEffect(() => {
    setDeployed(true)
    if (current === '/post-deployment' || (!productKey && !org)) return
    let cancelled = false
    const releases = productKey ? fetchProduct(productKey).then(p => p.releases) : fetchOrgComponents(org!)
    // On failure the button stays usable.
    releases.then(list => { if (!cancelled) setDeployed(anyDeployed(list)) }).catch(() => {})
    return () => { cancelled = true }
  }, [current, productKey, org])

  return (
    <nav aria-label="Reports" className="ml-auto flex flex-wrap justify-end gap-2">
      {REPORTS.filter(r => r.path !== current && (showDeployments || r.path !== '/post-deployment')).map(r => r.path === '/post-deployment'
        ? <PostDeploymentLink key={r.path} href={r.path + query} className={BUTTON} deployed={deployed} />
        : <Link key={r.path} href={r.path + query} className={BUTTON}>{r.path === '/releases' && !showDeployments ? 'Published Releases' : r.label}</Link>
      )}
    </nav>
  )
}
