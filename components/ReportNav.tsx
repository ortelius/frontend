import React from 'react'
import Link from 'next/link'

const REPORTS = [
  { path: '/releases', label: 'Published Releases and Deployments' },
  { path: '/post-deployment', label: 'Post-Deployment CVE Exposure' },
  { path: '/cve-metrics', label: 'CVE Metrics' }
]

// Buttons to the other two reports, keeping the product scope. The organization
// scope is the selected organization, so it needs no parameter.
export default function ReportNav ({ current, productKey }: { current: string, productKey?: string | null }) {
  const query = productKey ? `?product=${encodeURIComponent(productKey)}` : ''
  return (
    <nav aria-label="Reports" className="ml-auto flex flex-wrap justify-end gap-2">
      {REPORTS.filter(r => r.path !== current).map(r => (
        <Link key={r.path} href={r.path + query} className="rounded-md bg-brand-nav px-4 py-2 text-sm font-semibold text-white! hover:opacity-90">
          {r.label}
        </Link>
      ))}
    </nav>
  )
}
