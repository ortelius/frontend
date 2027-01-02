'use client'

// Top 10 Vulnerable Packages by Affected Projects: public data, no sign-in.

import React, { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useAuth } from '@/context/AuthContext'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import { useWaitCursor } from '@/context/WaitCursorContext'
import { ecosystemName, fetchVulnerablePackages, type VulnerablePackage, type VulnerablePackageReport } from '@/lib/topPackages'

const TH = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-brand-muted'
const TD = 'px-3 py-2 align-top text-sm text-brand-text'
const NUM = `${TD} text-right tabular-nums`
const BADGE = 'whitespace-nowrap rounded border px-2 py-0.5 text-xs font-semibold tabular-nums'
const CRITICAL = `${BADGE} bg-sev-critical-bg text-sev-critical-text border-sev-critical-border`
const HIGH = `${BADGE} bg-sev-high-bg text-sev-high-text border-sev-high-border`

const cardHref = (org: string) => `/?view=discover&org=${encodeURIComponent(org)}`

function PackageName ({ pkg, onMissing }: { pkg: VulnerablePackage, onMissing: (p: VulnerablePackage) => void }) {
  const className = 'text-left font-semibold text-brand-link hover:underline break-words'
  return pkg.org
    ? <Link href={cardHref(pkg.org)} className={className} title={`Open the ${pkg.org} organization card`}>{pkg.name}</Link>
    : <button type="button" onClick={() => onMissing(pkg)} className={className}>{pkg.name}</button>
}

// One series, so one hue and no legend; the values are written beside each bar.
function Chart ({ packages, onMissing }: { packages: VulnerablePackage[], onMissing: (p: VulnerablePackage) => void }) {
  const most = Math.max(...packages.map(p => p.affected_projects), 1)
  return (
    <figure className="rounded-xl border border-brand-border bg-brand-card p-4">
      <figcaption className="mb-3 text-base font-semibold text-brand-text">Affected projects by package</figcaption>
      <ul className="space-y-1">
        {packages.map(p => (
          <li
            key={p.purl}
            title={`${p.name}: ${p.affected_projects} of ${p.total_projects} projects affected (${p.exposure}%)`}
            className="grid grid-cols-1 items-center gap-x-3 gap-y-1 rounded-md px-2 py-1 hover:bg-brand-raised sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]"
          >
            <span className="truncate text-sm"><PackageName pkg={p} onMissing={onMissing} /></span>
            <span className="flex items-center gap-2 border-l border-brand-border">
              <span className="h-4 rounded-r bg-brand-link" style={{ width: `calc((100% - 3rem) * ${p.affected_projects / most})` }} />
              <span className="text-sm font-semibold tabular-nums text-brand-text">{p.affected_projects}</span>
            </span>
            <span className="flex gap-2">
              <span className={CRITICAL}>{p.critical} critical</span>
              <span className={HIGH}>{p.high} high</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

// Shown for a package with no organization card yet.
function AddDialog ({ pkg, onClose }: { pkg: VulnerablePackage, onClose: () => void }) {
  const router = useRouter()
  const { user } = useAuth()
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
      onKeyDown={e => { if (e.key === 'Escape') onClose() }}
    >
      <div
        role="alertdialog" aria-modal="true" aria-labelledby="add-org-title"
        className="w-full max-w-md rounded-xl border border-brand-border bg-brand-card p-6 shadow-xl"
        onClick={e => e.stopPropagation()}
      >
        <h2 id="add-org-title" className="text-lg font-semibold text-brand-text">No organization card yet</h2>
        <p className="mt-2 text-sm text-brand-muted break-words">
          Ortelius has no organization for <strong>{pkg.name}</strong>. {user ? 'Do you want to add it?' : 'Sign in to add it.'}
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-md border border-brand-border bg-brand-card px-4 py-2 text-sm font-semibold text-brand-text">Cancel</button>
          <button
            type="button" autoFocus
            onClick={() => router.push(user ? `/welcome?repo=${encodeURIComponent(pkg.search)}` : '/')}
            className="rounded-md bg-brand-nav px-4 py-2 text-sm font-semibold text-white! hover:opacity-90"
          >
            {user ? 'Add organization' : 'Sign In'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Report () {
  useHideSidebarToggle(true)
  const router = useRouter()
  const asked = useSearchParams().get('ecosystem') ?? ''
  const [report, setReport] = useState<VulnerablePackageReport | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState<VulnerablePackage | null>(null)
  useWaitCursor(loading)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    fetchVulnerablePackages(asked)
      .then(r => { if (!cancelled) setReport(r) })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the report') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [asked])

  const packages = report?.packages ?? []

  return (
    <main className="w-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-5 px-6 py-6">
        <div>
          <Link href="/?view=discover" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-link hover:underline">
            <ArrowBackIcon sx={{ fontSize: 16 }} aria-hidden="true" />
            Discover Software
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-brand-text">Top 10 Vulnerable Packages by Affected Projects</h1>
          <p className="mt-1 max-w-3xl text-brand-muted">
            Discover which open-source packages have the largest vulnerability blast radius across the software ecosystem. Rankings are based on the number of software projects using package versions affected by Critical or High vulnerabilities.
          </p>
        </div>

        {!!report?.ecosystems.length && (
          <label className="flex items-center gap-2 text-sm font-semibold text-brand-text">
            Ecosystem
            <select
              value={asked && report.ecosystems.includes(asked) ? asked : report.ecosystem}
              onChange={e => router.replace(`/top-packages?ecosystem=${encodeURIComponent(e.target.value)}`)}
              className="rounded-md border border-brand-border bg-brand-card px-3 py-1.5 text-sm text-brand-text"
            >
              {report.ecosystems.map(type => <option key={type} value={type}>{ecosystemName(type)}</option>)}
            </select>
          </label>
        )}

        {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
        {loading && <p role="status" className="text-sm text-brand-muted">Ranking packages…</p>}
        {!loading && !error && packages.length === 0 && (
          <p className="rounded-lg border border-dashed border-brand-border px-4 py-6 text-center text-sm text-brand-muted">
            No public projects use a package version with a Critical or High vulnerability.
          </p>
        )}

        {!loading && !error && packages.length > 0 && (
          <>
            <Chart packages={packages} onMissing={setMissing} />
            <div className="overflow-x-auto rounded-xl border border-brand-border bg-brand-card">
              <table className="w-full border-collapse">
                <thead className="border-b border-brand-border">
                  <tr>
                    <th scope="col" className={TH}>Package name / PURL</th>
                    {['Projects using', 'Affected projects', 'Exposure', 'Critical CVEs', 'High CVEs'].map(h => (
                      <th key={h} scope="col" className={`${TH} text-right`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {packages.map(p => (
                    <tr key={p.purl} className="border-b border-brand-border last:border-0">
                      <td className={TD}>
                        <PackageName pkg={p} onMissing={setMissing} />
                        <div className="font-mono text-xs text-brand-muted break-words">{p.purl}</div>
                      </td>
                      <td className={NUM}>{p.total_projects}</td>
                      <td className={NUM}>{p.affected_projects}</td>
                      <td className={NUM}>{p.exposure}%</td>
                      <td className={NUM}>{p.critical}</td>
                      <td className={NUM}>{p.high}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-brand-muted">
              Counts the latest public release of each project. A CVE and its aliases count once.
              {report && ` Updated ${new Date(report.generated_at).toLocaleString()}.`}
            </p>
          </>
        )}
      </div>
      {missing && <AddDialog pkg={missing} onClose={() => setMissing(null)} />}
    </main>
  )
}

// useSearchParams requires a Suspense boundary.
export default function TopPackagesPage () {
  return (
    <Suspense fallback={null}>
      <Report />
    </Suspense>
  )
}
