'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useOrg } from '@/context/OrgContext'
import {
  graphqlQuery,
  GET_SYNCED_ENDPOINTS,
  GET_ENDPOINT_DETAILS
} from '@/lib/graphql'
import { GetSyncedEndpointsResponse } from '@/lib/types'
import { getRelativeTime } from '@/lib/dataTransform'

import WhatshotIcon from '@mui/icons-material/Whatshot'
import { Bomb } from '@/components/icons'

interface EndpointDetailsResponse {
  endpointDetails: {
    endpoint_name: string
    releases: Array<{
      vulnerabilities: Array<{
        cve_id: string
        severity_rating: string
        severity_score: number
        package: string
      }>
    }>
  }
}

interface Finding {
  cve_id: string
  package: string
  severity: 'critical' | 'high'
  score: number
}

interface EndpointGroup {
  name: string
  type: string
  lastSync: string | null
  critical: number
  high: number
  findings: Finding[]
}

// Fetch endpoint details a few at a time so a large org doesn't fire
// hundreds of simultaneous requests.
const BATCH_SIZE = 5
// Endpoints that haven't synced in this many days are flagged as stale
const STALE_DAYS = 7

const isStale = (lastSync: string | null | undefined) => {
  if (!lastSync) return true
  const t = new Date(lastSync).getTime()
  if (Number.isNaN(t)) return true
  return Date.now() - t > STALE_DAYS * 24 * 60 * 60 * 1000
}

export default function CriticalHighEndpointTable() {
  const { selectedOrg } = useOrg()
  const [groups, setGroups] = useState<EndpointGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedOrg) return
    let cancelled = false

    const load = async () => {
      try {
        setLoading(true)
        setError(null)

        const list = await graphqlQuery<GetSyncedEndpointsResponse>(
          GET_SYNCED_ENDPOINTS,
          { limit: 1000, org: selectedOrg }
        )

        // Only endpoints that report critical or high findings need a detail lookup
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

        for (let i = 0; i < collected.length; i += BATCH_SIZE) {
          const batch = collected.slice(i, i + BATCH_SIZE)
          const results = await Promise.allSettled(
            batch.map(g =>
              graphqlQuery<EndpointDetailsResponse>(GET_ENDPOINT_DETAILS, { name: g.name })
            )
          )

          results.forEach((res, idx) => {
            const group = batch[idx]
            if (res.status !== 'fulfilled') {
              console.error('Failed to load endpoint details:', group.name, res.reason)
              return
            }
            const seen = new Set<string>()

            res.value.endpointDetails.releases?.forEach(release => {
              release.vulnerabilities?.forEach(v => {
                const sev = v.severity_rating?.toLowerCase()
                if (sev !== 'critical' && sev !== 'high') return

                // Same CVE/package can appear in several releases on one endpoint
                const key = `${v.cve_id}|${v.package}`
                if (seen.has(key)) return
                seen.add(key)

                group.findings.push({
                  cve_id: v.cve_id,
                  package: v.package,
                  severity: sev,
                  score: v.severity_score ?? 0
                })
              })
            })

            group.findings.sort((a, b) => {
              if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1
              return b.score - a.score
            })
          })
        }

        // Most exposed endpoints first: critical count, then critical + high
        collected.sort((a, b) => {
          if (b.critical !== a.critical) return b.critical - a.critical
          return b.critical + b.high - (a.critical + a.high)
        })

        if (!cancelled) setGroups(collected)
      } catch (err) {
        console.error('Error loading critical/high summary:', err)
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load vulnerabilities')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [selectedOrg])

  const totalFindings = groups.reduce((s, g) => s + g.findings.length, 0)
  const thClass = 'px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider'

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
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
          <div className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
          Loading critical and high risk vulnerabilities...
        </div>
      ) : error ? (
        <p className="py-4 text-sm text-red-700">{error}</p>
      ) : groups.length === 0 ? (
        <p className="py-4 text-sm text-gray-500">No critical or high risk vulnerabilities found on synced endpoints.</p>
      ) : (
        <div className="overflow-auto border rounded-lg max-h-[32rem]">
          <table className="min-w-full">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className={thClass}>Severity</th>
                <th className={thClass}>CVE</th>
                <th className={thClass}>Score</th>
                <th className={thClass}>Package</th>
              </tr>
            </thead>
            {groups.map(group => (
              <tbody key={group.name} className="bg-white">
                {/* Endpoint header: name, counts, last sync, link */}
                <tr className="bg-blue-50 border-t-2 border-blue-200">
                  <td colSpan={4} className="px-4 py-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-sm font-bold text-gray-900">{group.name}</span>
                      {group.type && (
                        <span className="text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">{group.type}</span>
                      )}
                      <span className="text-xs font-semibold text-red-600">{group.critical} critical</span>
                      <span className="text-xs font-semibold text-orange-600">{group.high} high</span>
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
                        href={`/endpoint/${encodeURIComponent(group.name)}`}
                        className="ml-auto text-sm text-blue-600 hover:text-blue-700 hover:underline"
                      >
                        View endpoint
                      </Link>
                    </div>
                  </td>
                </tr>
                {group.findings.length === 0 ? (
                  <tr className="border-b">
                    <td colSpan={4} className="px-4 py-2 text-sm text-gray-500">
                      Vulnerability details could not be loaded for this endpoint.
                    </td>
                  </tr>
                ) : (
                  group.findings.map((f, index) => (
                    <tr key={`${f.cve_id}-${f.package}-${index}`} className="border-b hover:bg-gray-50">
                      <td className="px-4 py-2 text-sm">
                        <span className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 w-fit ${
                          f.severity === 'critical' ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800'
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
