'use client'

// One organization's vulnerability details: a summary card for each project.

import React, { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import ComponentCard from '@/components/ComponentCard'
import MySoftwareBackLink from '@/components/MySoftwareBackLink'
import PostDeploymentLink from '@/components/PostDeploymentLink'
import { anyDeployed } from '@/components/ReportNav'
import { useShowDeployments } from '@/context/DeploymentsContext'
import { useAuth } from '@/context/AuthContext'
import { useOrg } from '@/context/OrgContext'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import { fetchOrgComponents, type ProductRelease } from '@/lib/products'
import { useWaitCursor } from '@/context/WaitCursorContext'

const HEADER_BUTTON = 'px-4 py-2 rounded-md bg-brand-nav text-sm font-semibold text-white! hover:opacity-90'

function OrganizationContent () {
  useHideSidebarToggle(true)
  const params = useSearchParams()
  const org = params.get('org') ?? ''
  // all=1 marks an organization outside My Software, which the report needs to know.
  const reportScope = `org=${encodeURIComponent(org)}${params.get('all') === '1' ? '&all=1' : ''}`
  const { isLoading: authLoading } = useAuth()
  const showDeployments = useShowDeployments()
  const { setSelectedOrg } = useOrg()
  const [loaded, setLoaded] = useState<{ org: string, releases: ProductRelease[] }>()
  const [error, setError] = useState<string | null>(null)
  useWaitCursor(!!org && loaded?.org !== org && !error)

  useEffect(() => {
    if (authLoading || !org) return
    let cancelled = false
    setError(null)
    fetchOrgComponents(org)
      .then(releases => { if (!cancelled) setLoaded({ org, releases }) })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Request failed') })
    return () => { cancelled = true }
  }, [org, authLoading])

  const releases = loaded?.org === org ? loaded.releases : null
  // The organization reports read the selected organization.
  const select = () => setSelectedOrg(org)

  return (
    <main className="flex-1 overflow-y-auto bg-brand-bg w-full">
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-4">
        <MySoftwareBackLink />
        <header className="flex flex-wrap items-start gap-3">
          <div className="flex-1 min-w-64">
            <h1 className="text-2xl font-bold text-brand-text break-words">{org ? `Organization Details for ${org}` : 'No organization selected'}</h1>
            <p className="text-sm text-brand-text-soft">Vulnerability details for the latest published release of each project in this organization.</p>
            {releases && <p className="text-sm text-brand-muted">Projects: {releases.length}</p>}
          </div>
          {org && (
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              <Link href="/releases" onClick={select} className={HEADER_BUTTON}>
                {showDeployments ? 'Published Releases and Deployments' : 'Published Releases'}
              </Link>
              {showDeployments && <PostDeploymentLink href="/post-deployment" onClick={select} className={HEADER_BUTTON} deployed={!releases || anyDeployed(releases)} />}
              <Link href={`/vulnerability-exposure-index?${reportScope}`} className={HEADER_BUTTON}>
                Open Source CVE Exposure
              </Link>
              <Link href="/cve-metrics" onClick={select} className={HEADER_BUTTON}>
                CVE Metrics
              </Link>
            </div>
          )}
        </header>

        <h2 className="text-xl font-bold text-brand-text">{org} Projects</h2>

        {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{error}</p>}
        {org && !releases && !error && <p role="status" className="text-sm text-brand-muted">Beaming up projects…</p>}
        {releases?.length === 0 && <p className="text-sm text-brand-muted">No published releases yet.</p>}
        {releases && releases.length > 0 && (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(360px,100%),1fr))] gap-5">
            {releases.map(r => <ComponentCard key={r.name} release={r} reportScope={reportScope} linkLabel="Project CVE Metrics" />)}
          </ul>
        )}
      </div>
    </main>
  )
}

export default function Page () {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Beaming up projects...</div>}>
      <OrganizationContent />
    </Suspense>
  )
}
