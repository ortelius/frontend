'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import ExposureSummary, { formatCount, pluralize, type ExposureData } from '@/components/ExposureSummary'
import { useShowDeployments } from '@/context/DeploymentsContext'
import { LATEST, type ProductRelease } from '@/lib/products'

/** The vulnerability summary figures of one release. */
export function releaseExposure (release: ProductRelease): ExposureData {
  const { critical = 0, high = 0, medium = 0, low = 0 } = release
  return {
    post_deployment: release.post_deployment,
    since_publish: release.since_publish,
    total_vulnerabilities: critical + high + medium + low,
    critical_count: critical,
    high_count: high,
    medium_count: medium,
    low_count: low,
    synced_endpoint_count: release.synced_endpoint_count ?? 0,
    total_dependencies: release.dependency_count ?? 0
  }
}

// Summary card for one project of an organization.
export default function ComponentCard ({ release, reportScope, linkLabel }: {
  release: ProductRelease
  reportScope: string // query string that scopes the exposure report
  linkLabel?: string // label of the card's main button
}) {
  const [logoFailed, setLogoFailed] = useState(false)
  const showDeployments = useShowDeployments()
  const { name, available, pending } = release
  const org = release.org ?? (pending ? name.split('/')[0] : undefined)
  const version = release.resolved_version ?? release.version
  const product = reportScope.startsWith('product=') ? `&${reportScope}` : ''
  const href = `/release/${encodeURIComponent(name)}?version=${encodeURIComponent(version)}${product}`
  const endpoints = release.synced_endpoint_count ?? 0

  return (
    // The title link is stretched over the card; other controls sit above it.
    <li className={`relative flex flex-col rounded-xl border border-brand-border bg-brand-card p-5 shadow-sm ${available ? 'hover:shadow-md focus-within:ring-2 focus-within:ring-brand-link' : 'opacity-75'}`}>
      <div className="flex items-center gap-3 min-w-0 pb-4">
        <div className="h-11 w-11 rounded-lg flex items-center justify-center flex-shrink-0 text-sm font-semibold bg-brand-banner text-brand-link" aria-hidden="true">
          {org && !logoFailed
            ? <img src={`https://github.com/${encodeURIComponent(org)}.png?size=80`} alt="" width={44} height={44} loading="lazy" onError={() => setLogoFailed(true)} className="h-11 w-11 rounded-lg object-cover" />
            : name.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold text-brand-text text-lg break-words">
            {available ? <Link href={href} className="after:absolute after:inset-0">{name}</Link> : name}
          </h3>
          <p className="text-sm text-brand-muted break-words">
            {available
              ? `${version}${release.version === LATEST ? ' (latest)' : ' (pinned)'}${showDeployments ? ` · ${formatCount(endpoints)} live ${pluralize(endpoints, 'endpoint', 'endpoints')}` : ''}`
              : pending ? 'Awaiting first scan' : `${release.version} is no longer available`}
          </p>
        </div>
      </div>

      {pending && <p className="text-sm text-brand-muted">No releases imported yet. Figures appear after the scanner imports one.</p>}

      {available && (
        <ExposureSummary
          linkLabel={linkLabel}
          exposureHref={`/vulnerability-exposure-index?${reportScope}&project=${encodeURIComponent(name)}`}
          openSubtitle={`In version ${version}`}
          data={releaseExposure(release)}
        />
      )}
    </li>
  )
}
