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

interface Row {
  endpoint: string
  cve_id: string
  package: string
  severity: 'critical' | 'high'
  score: number
}

// Fetch endpoint details a few at a time so a large org doesn't fire
// hundreds of simultaneous requests.
const BATCH_SIZE = 5

export default function CriticalHighEndpointTable() {
  const { selectedOrg } = useOrg()
  const [rows, setRows] = useState<Row[]>([])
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
        const names = (list.syncedEndpoints || [])
          .filter(e => (e.total_vulnerabilities?.critical ?? 0) + (e.total_vulnerabilities?.high ?? 0) > 0)
          .map(e => e.endpoint_name)

        const collected: Row[] = []

        for (let i = 0; i < names.length; i += BATCH_SIZE) {
          const batch = names.slice(i, i + BATCH_SIZE)
          const results = await Promise.allSettled(
            batch.map(name =>
              graphqlQuery<EndpointDetailsResponse>(GET_ENDPOINT_DETAILS, { name })
            )
          )

          results.forEach((res, idx) => {
            if (res.status !== 'fulfilled') {
              console.error('Failed to load endpoint details:', batch[idx], res.reason)
              return
            }
            const detail = res.value.endpointDetails
            const seen = new Set<string>()

            detail.releases?.forEach(release => {
              release.vulnerabilities?.forEach(v => {
                const sev = v.severity_rating?.toLowerCase()
                if (sev !== 'critical' && sev !== 'high') return

                // Same CVE/package can appear in several releases on one endpoint
                const key = `${v.cve_id}|${v.package}`
                if (seen.has(key)) return
                seen.add(key)

                collected.push({
                  endpoint: detail.endpoint_name,
                  cve_id: v.cve_id,
                  package: v.package,
                  severity: sev,
                  score: v.severity_score ?? 0
                })
              })
            })
          })
        }

        collected.sort((a, b) => {
          if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1
          if (b.score !== a.score) return b.score - a.score
          return a.endpoint.localeCompare(b.endpoint)
        })

        if (!cancelled) setRows(collected)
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

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold text-gray-900">Critical &amp; High Risk Vulnerabilities by Endpoint</h2>
        {!loading && !error && (
          <span className="text-xs text-gray-500">{rows.length} finding{rows.length === 1 ? '' : 's'}</span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-3 py-6 text-sm text-gray-500">
          <div className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
          Loading critical and high risk vulnerabilities...
        </div>
      ) : error ? (
        <p className="py-4 text-sm text-red-700">{error}</p>
      ) : rows.length === 0 ? (
        <p className="py-4 text-sm text-gray-500">No critical or high risk vulnerabilities found on synced endpoints.</p>
      ) : (
        <div className="overflow-auto border rounded-lg max-h-96">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">Endpoint</th>
                <th className="px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">Severity</th>
                <th className="px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">CVE</th>
                <th className="px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">Package</th>
                <th className="px-4 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">Details</th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {rows.map((row, index) => (
                <tr key={`${row.endpoint}-${row.cve_id}-${row.package}-${index}`} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-2 text-sm text-gray-700">{row.endpoint}</td>
                  <td className="px-4 py-2 text-sm">
                    <span className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 w-fit ${
                      row.severity === 'critical' ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800'
                    }`}>
                      {row.severity === 'critical'
                        ? <Bomb size={12} color="rgb(185, 28, 28)" />
                        : <WhatshotIcon sx={{ width: 12, height: 12, color: 'rgb(194, 65, 12)' }} />}
                      {row.severity.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-sm text-gray-700">{row.cve_id}</td>
                  <td className="px-4 py-2 text-sm text-gray-700">{row.package}</td>
                  <td className="px-4 py-2 text-sm">
                    <Link
                      href={`/endpoint/${encodeURIComponent(row.endpoint)}`}
                      className="text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      View endpoint
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
