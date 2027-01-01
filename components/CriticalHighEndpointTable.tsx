'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import type { ReportScope } from '@/lib/reportScope'
import {
  graphqlQuery,
  GET_SYNCED_ENDPOINTS,
  GET_CRITICAL_HIGH_BY_ENDPOINT
} from '@/lib/graphql'
import { GetSyncedEndpointsResponse, GetCriticalHighByEndpointResponse } from '@/lib/types'
import { getRelativeTime } from '@/lib/dataTransform'

import WhatshotIcon from '@mui/icons-material/Whatshot'
import { Bomb } from '@/components/icons'
import { useWaitCursor } from '@/context/WaitCursorContext'
import { useProductQuery } from '@/components/ProductBackLink'

interface Finding {
  cve_id: string
  package: string
  severity: 'critical' | 'high'
  score: number
}

/** How many different vulnerabilities are deployed, each counted once. */
export interface UniqueCounts {
  critical: number
  high: number
}

interface EndpointGroup {
  name: string
  type: string
  lastSync: string | null
  critical: number
  high: number
  findings: Finding[]
}

// Endpoints that haven't synced in this many days are flagged as stale
const STALE_DAYS = 7

const isStale = (lastSync: string | null | undefined) => {
  if (!lastSync) return true
  const t = new Date(lastSync).getTime()
  if (Number.isNaN(t)) return true
  return Date.now() - t > STALE_DAYS * 24 * 60 * 60 * 1000
}

export default function CriticalHighEndpointTable({ scope, onUnique }: {
  scope: ReportScope
  onUnique?: (counts: UniqueCounts | null) => void // null while loading
}) {
  const product = useProductQuery()
  const [groups, setGroups] = useState<EndpointGroup[]>([])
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
        onUnique?.(null)

        // Two requests regardless of org size: the endpoint list (for the
        // per-endpoint header) and the server-side Critical/High join.
        const [list, flat] = await Promise.all([
          graphqlQuery<GetSyncedEndpointsResponse>(
            GET_SYNCED_ENDPOINTS,
            { limit: 1000, org: scope.org, names: scope.names }
          ),
          graphqlQuery<GetCriticalHighByEndpointResponse>(
            GET_CRITICAL_HIGH_BY_ENDPOINT,
            { org: scope.org, names: scope.names }
          )
        ])

        // Only endpoints that report critical or high findings are shown
        const exposed = (list.syncedEndpoints || []).filter(
          e => (e.total_vulnerabilities?.critical ?? 0) + (e.total_vulnerabilities?.high ?? 0) > 0
        )

        const collected: EndpointGroup[] = exposed.map(e => ({
          name: e.endpoint_name,
          type: e.endpoint_type,
          lastSync: e.last_sync || null,
          critical: e.total_vulnerabilities?.critical ?? 0,
          high: e.total_vulnerabilities?.high ?? 0,
          findings: []
        }))

        const byName = new Map(collected.map(g => [g.name, g]))
        const seen = new Set<string>()

        // Critical wins when advisories for one vulnerability disagree.
        const unique = new Map<string, 'critical' | 'high'>()

        for (const row of flat.criticalHighByEndpoint || []) {
          const group = byName.get(row.endpoint_name)
          if (!group) continue

          const sev = row.severity_rating?.toLowerCase()
          if (sev !== 'critical' && sev !== 'high') continue

          // Defensive: the server already de-duplicates CVE/package per endpoint
          const key = `${row.endpoint_name}|${row.cve_id}|${row.package}`
          if (seen.has(key)) continue
          seen.add(key)

          const id = row.vuln_id || row.cve_id
          if (unique.get(id) !== 'critical') unique.set(id, sev)

          group.findings.push({
            cve_id: row.cve_id,
            package: row.package,
            severity: sev,
            score: row.severity_score ?? 0
          })
        }

        collected.forEach(group => {
          group.findings.sort((a, b) => {
            if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1
            return b.score - a.score
          })
        })

        // Most exposed endpoints first: critical count, then critical + high
        collected.sort((a, b) => {
          if (b.critical !== a.critical) return b.critical - a.critical
          return b.critical + b.high - (a.critical + a.high)
        })

        if (!cancelled) {
          setGroups(collected)
          const critical = [...unique.values()].filter(s => s === 'critical').length
          onUnique?.({ critical, high: unique.size - critical })
        }
      } catch (err) {
        console.error('Error loading critical/high summary:', err)
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load vulnerabilities')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [scope, onUnique])

  const totalFindings = groups.reduce((s, g) => s + g.findings.length, 0)
  const thClass = 'px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider'

  return (
    <div className="bg-brand-card rounded-xl border border-brand-border shadow-sm p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold text-gray-900">Critical &amp; High Risk Vulnerabilities by Endpoint</h2>
        {!loading && !error && (
          <span className="text-xs text-gray-500">
            {groups.length} endpoint{groups.length === 1 ? '' : 's'} · {totalFindings} finding{totalFindings === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-3 py-6 text-sm text-gray-500">
          Beaming up critical and high risk vulnerabilities...
        </div>
      ) : error ? (
        <p className="py-4 text-sm text-red-700">{error}</p>
      ) : groups.length === 0 ? (
        <p className="py-4 text-sm text-gray-500">No critical or high risk vulnerabilities found on synced endpoints.</p>
      ) : (
        <div className="overflow-auto border rounded-lg max-h-[32rem]">
          <table className="min-w-full">
            <thead className="bg-brand-bg sticky top-0 z-10">
              <tr>
                <th className={thClass}>Severity</th>
                <th className={thClass}>CVE</th>
                <th className={thClass}>Score</th>
                <th className={thClass}>Package</th>
              </tr>
            </thead>
            {groups.map(group => (
              <tbody key={group.name} className="bg-brand-card">
                {/* Endpoint header: name, counts, last sync, link */}
                <tr className="bg-brand-banner border-t-2 border-brand-border">
                  <td colSpan={4} className="px-4 py-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-sm font-bold text-gray-900">{group.name}</span>
                      {group.type && !/^\d+$/.test(group.type) && (
                        <span className="text-xs px-1.5 py-0.5 rounded bg-brand-banner text-brand-link-hover">{group.type}</span>
                      )}
                      <span className="text-xs font-semibold text-sev-critical-solid">{group.critical} critical</span>
                      <span className="text-xs font-semibold text-sev-high-solid">{group.high} high</span>
                      <span className="text-xs text-gray-500">
                        last sync{' '}
                        {isStale(group.lastSync) ? (
                          <span className="px-1.5 py-0.5 rounded font-medium bg-yellow-100 text-yellow-800">
                            {group.lastSync ? getRelativeTime(group.lastSync) : 'never'}
                          </span>
                        ) : (
                          getRelativeTime(group.lastSync as string)
                        )}
                      </span>
                      <Link
                        href={`/endpoint/${encodeURIComponent(group.name)}?${product.slice(1)}`}
                        className="ml-auto text-sm text-brand-link hover:text-brand-link-hover hover:underline"
                      >
                        View endpoint
                      </Link>
                    </div>
                  </td>
                </tr>
                {group.findings.length === 0 ? (
                  <tr className="border-b">
                    <td colSpan={4} className="px-4 py-2 text-sm text-gray-500">
                      No critical or high findings are listed for this endpoint.
                    </td>
                  </tr>
                ) : (
                  group.findings.map((f, index) => (
                    <tr key={`${f.cve_id}-${f.package}-${index}`} className="border-b hover:bg-brand-bg">
                      <td className="px-4 py-2 text-sm">
                        <span className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 w-fit ${
                          f.severity === 'critical' ? 'bg-sev-critical-bg text-sev-critical-text' : 'bg-sev-high-bg text-sev-high-text'
                        }`}>
                          {f.severity === 'critical'
                            ? <Bomb size={12} color="rgb(185, 28, 28)" />
                            : <WhatshotIcon sx={{ width: 12, height: 12, color: 'rgb(194, 65, 12)' }} />}
                          {f.severity.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-700">{f.cve_id}</td>
                      <td className="px-4 py-2 text-sm text-gray-700">{f.score}</td>
                      <td className="px-4 py-2 text-sm text-gray-700">{f.package}</td>
                    </tr>
                  ))
                )}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </div>
  )
}
