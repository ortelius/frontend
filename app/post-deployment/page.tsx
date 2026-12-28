'use client'

import { useWaitCursor } from '@/context/WaitCursorContext'
import React, { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import ProductBackLink from '@/components/ProductBackLink'
import OrgBackLink from '@/components/OrgBackLink'
import { useReportScope } from '@/lib/reportScope'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import {
  graphqlQuery,
  GET_SYNCED_ENDPOINTS,
  GET_RELEASE_TIMELINE
} from '@/lib/graphql'
import {
  GetSyncedEndpointsResponse,
  GetReleaseTimelineResponse,
  SyncedEndpoint
} from '@/lib/types'
import CriticalHighEndpointTable from '@/components/CriticalHighEndpointTable'

import GppMaybeIcon from '@mui/icons-material/GppMaybe'
import HubIcon from '@mui/icons-material/Hub'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import SyncProblemIcon from '@mui/icons-material/SyncProblem'

// Endpoints that haven't synced in this many days are flagged as stale
const STALE_DAYS = 7
// Fetch release timelines a few at a time instead of all at once
const BATCH_SIZE = 5

interface ReleaseChange {
  name: string
  currentVersion: string
  previousVersion: string | null
  endpointCount: number
  critHighNow: number
  critHighBefore: number | null
  delta: number | null
}

const formatNumber = (n: number) => n.toLocaleString('en-US')

const critHigh = (e: SyncedEndpoint) =>
  (e.total_vulnerabilities?.critical ?? 0) + (e.total_vulnerabilities?.high ?? 0)

const isStale = (lastSync: string | null | undefined) => {
  if (!lastSync) return true
  const t = new Date(lastSync).getTime()
  if (Number.isNaN(t)) return true
  return Date.now() - t > STALE_DAYS * 24 * 60 * 60 * 1000
}

function PostDeploymentExposure() {
  // Like the dashboard, this page has no sidebar
  useHideSidebarToggle(true)

  const scope = useReportScope()
  const [endpoints, setEndpoints] = useState<SyncedEndpoint[]>([])
  const [changes, setChanges] = useState<ReleaseChange[]>([])
  const [loading, setLoading] = useState(true)
  useWaitCursor(loading)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!scope.ready) return
    let cancelled = false

    const load = async () => {
      try {
        setLoading(true)
        setError(null)

        const list = await graphqlQuery<GetSyncedEndpointsResponse>(
          GET_SYNCED_ENDPOINTS,
          { limit: 1000, org: scope.org, names: scope.names }
        )
        const eps = list.syncedEndpoints || []

        // Every release that runs on at least one endpoint
        const releaseNames = Array.from(
          new Set(eps.flatMap(e => (e.releases || []).map(r => r.release_name)))
        )

        const rows: ReleaseChange[] = []
        for (let i = 0; i < releaseNames.length; i += BATCH_SIZE) {
          const batch = releaseNames.slice(i, i + BATCH_SIZE)
          const results = await Promise.allSettled(
            batch.map(name =>
              graphqlQuery<GetReleaseTimelineResponse>(GET_RELEASE_TIMELINE, { name })
            )
          )

          results.forEach((res, idx) => {
            if (res.status !== 'fulfilled') {
              console.error('Failed to load release timeline:', batch[idx], res.reason)
              return
            }
            // Oldest to newest by build date (entries without a date keep their order)
            const entries = [...(res.value.releaseTimeline || [])].sort((a, b) => {
              const ta = a.build_date ? new Date(a.build_date).getTime() : 0
              const tb = b.build_date ? new Date(b.build_date).getTime() : 0
              return ta - tb
            })

            // "Current" = the newest version actually deployed to an endpoint;
            // "previous" = the version built just before it.
            let deployedIdx = -1
            entries.forEach((entry, n) => {
              if (entry.endpoint_count > 0) deployedIdx = n
            })
            if (deployedIdx < 0) return

            const current = entries[deployedIdx]
            const previous = deployedIdx > 0 ? entries[deployedIdx - 1] : null
            const now = current.critical_count + current.high_count
            const before = previous ? previous.critical_count + previous.high_count : null

            rows.push({
              name: batch[idx],
              currentVersion: current.version,
              previousVersion: previous ? previous.version : null,
              endpointCount: current.endpoint_count,
              critHighNow: now,
              critHighBefore: before,
              delta: before === null ? null : now - before
            })
          })
        }

        // Biggest increases first, then releases with no previous version
        rows.sort((a, b) => (b.delta ?? -Infinity) - (a.delta ?? -Infinity))

        if (!cancelled) {
          setEndpoints(eps)
          setChanges(rows)
        }
      } catch (err) {
        console.error('Error loading post-deployment exposure:', err)
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load data')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [scope])

  const totalCritical = endpoints.reduce((s, e) => s + (e.total_vulnerabilities?.critical ?? 0), 0)
  const totalHigh = endpoints.reduce((s, e) => s + (e.total_vulnerabilities?.high ?? 0), 0)
  const exposedEndpoints = endpoints.filter(e => critHigh(e) > 0)
  const staleEndpoints = endpoints.filter(e => isStale(e.last_sync))
  const netChange = changes.reduce((s, c) => s + (c.delta ?? 0), 0)

  const Card = ({ title, value, note, icon: Icon, colorClass }: any) => (
    <div className="bg-brand-card p-5 rounded-xl border border-brand-border shadow-sm flex flex-col h-full">
      <div className={`p-2 rounded-lg w-fit mb-2 bg-brand-bg ${colorClass}`}>
        <Icon />
      </div>
      <h3 className="text-sm font-medium text-gray-500 mb-1">{title}</h3>
      <span className="text-2xl font-bold text-gray-900">{value}</span>
      {note && <p className="mt-auto pt-3 text-xs text-gray-400 leading-relaxed">{note}</p>}
    </div>
  )

  const thClass = 'px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider'

  return (
    <div className="flex-1 px-6 py-6 overflow-y-auto bg-brand-bg space-y-6">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          {scope.productKey ? <ProductBackLink productKey={scope.productKey} /> : <OrgBackLink org={scope.org} />}
          <Link
            href={scope.productKey ? `/releases?product=${encodeURIComponent(scope.productKey)}` : '/releases'}
            className="inline-flex items-center gap-1.5 rounded-md bg-brand-nav px-4 py-2 text-sm font-semibold text-white! hover:opacity-90"
          >
            <Inventory2Icon sx={{ fontSize: 18 }} aria-hidden="true" />
            {scope.productKey ? 'Product Published Releases and Deployments' : 'Published Releases and Deployments'}
          </Link>
        </div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <GppMaybeIcon sx={{ fontSize: 32 }} className="text-brand-link-hover" />
          <span>Post-Deployment CVE Exposure For{scope.label ? ` ${scope.label}` : ''}</span>
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Counts only software deployed to your endpoints. Published releases that are not deployed are not included.
        </p>
      </div>

      {scope.message ? (
        <p role="status" className="text-sm text-brand-muted">{scope.message}</p>
      ) : loading ? (
        <div className="flex items-center gap-3 py-12 text-sm text-gray-600">
          Beaming up post-deployment exposure...
        </div>
      ) : error ? (
        <div className="bg-red-50 text-red-800 p-4 rounded-lg">{error}</div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card
              title="Critical & High on Deployed Endpoints"
              value={formatNumber(totalCritical + totalHigh)}
              note={`${formatNumber(totalCritical)} critical · ${formatNumber(totalHigh)} high`}
              icon={WarningAmberIcon}
              colorClass="text-red-600"
            />
            <Card
              title="Endpoints with Critical or High"
              value={`${exposedEndpoints.length} of ${endpoints.length}`}
              note="Deployment endpoints running at least one critical or high finding"
              icon={HubIcon}
              colorClass="text-orange-600"
            />
            <Card
              title="Change vs Previous Release"
              value={`${netChange > 0 ? '+' : ''}${formatNumber(netChange)}`}
              note="Net change in critical + high across deployed releases, compared with the version built before each"
              icon={TrendingUpIcon}
              colorClass={netChange > 0 ? 'text-red-600' : 'text-green-600'}
            />
            <Card
              title="Stale Endpoints"
              value={formatNumber(staleEndpoints.length)}
              note={`No sync in over ${STALE_DAYS} days, so their data may be out of date`}
              icon={SyncProblemIcon}
              colorClass="text-yellow-600"
            />
          </div>

          {/* Critical & High findings grouped by endpoint (counts, last sync, CVE, package, link) */}
          <CriticalHighEndpointTable scope={scope} />

          {/* Change since the previous release */}
          <div className="bg-brand-card rounded-xl border border-brand-border shadow-sm p-5">
            <h2 className="text-lg font-bold text-gray-900 mb-1">Change Since the Previous Release</h2>
            <p className="text-sm text-gray-500 mb-3">
              For each deployed release: critical + high findings on the deployed version compared with the version built before it.
            </p>
            {changes.length === 0 ? (
              <p className="text-sm text-gray-500 py-2">No deployed releases found.</p>
            ) : (
              <div className="overflow-auto border rounded-lg max-h-96">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-brand-bg sticky top-0 z-10">
                    <tr>
                      <th className={thClass}>Release</th>
                      <th className={thClass}>Deployed Version</th>
                      <th className={thClass}>Previous Version</th>
                      <th className={`${thClass} text-right`}>Critical + High</th>
                      <th className={`${thClass} text-right`}>Previous</th>
                      <th className={`${thClass} text-right`}>Change</th>
                      <th className={`${thClass} text-right`}>Endpoints</th>
                    </tr>
                  </thead>
                  <tbody className="bg-brand-card">
                    {changes.map(c => (
                      <tr key={c.name} className="border-b hover:bg-brand-bg">
                        <td className="px-4 py-2 text-sm">
                          <Link
                            href={`/release/${encodeURIComponent(c.name)}?version=${encodeURIComponent(c.currentVersion)}`}
                            className="text-brand-link hover:text-brand-link-hover hover:underline"
                          >
                            {c.name}
                          </Link>
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-700">{c.currentVersion}</td>
                        <td className="px-4 py-2 text-sm text-gray-700">{c.previousVersion ?? '—'}</td>
                        <td className="px-4 py-2 text-sm text-right text-gray-900 font-semibold">{formatNumber(c.critHighNow)}</td>
                        <td className="px-4 py-2 text-sm text-right text-gray-700">{c.critHighBefore === null ? '—' : formatNumber(c.critHighBefore)}</td>
                        <td className="px-4 py-2 text-sm text-right">
                          {c.delta === null ? (
                            <span className="text-gray-400">—</span>
                          ) : c.delta > 0 ? (
                            <span className="font-semibold text-red-600">+{formatNumber(c.delta)}</span>
                          ) : c.delta < 0 ? (
                            <span className="font-semibold text-green-600">{formatNumber(c.delta)}</span>
                          ) : (
                            <span className="text-gray-500">0</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-sm text-right text-gray-700">{formatNumber(c.endpointCount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// useReportScope reads the URL, which needs a Suspense boundary.
export default function PostDeploymentExposurePage() {
  return (
    <Suspense fallback={null}>
      <PostDeploymentExposure />
    </Suspense>
  )
}
