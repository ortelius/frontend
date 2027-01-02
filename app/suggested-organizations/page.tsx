'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import AddIcon from '@mui/icons-material/Add'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CheckIcon from '@mui/icons-material/Check'
import DownloadIcon from '@mui/icons-material/Download'
import GroupAddIcon from '@mui/icons-material/GroupAdd'
import { useAuth } from '@/context/AuthContext'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import { useWaitCursor } from '@/context/WaitCursorContext'
import {
  addSuggestion, fetchSuggestions, suggestionsToCsv,
  type Suggestion, type SuggestionReport
} from '@/lib/suggestions'

const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const

const SEVERITY_CLASS: Record<string, string> = {
  CRITICAL: 'bg-sev-critical-bg text-sev-critical-text border-sev-critical-border',
  HIGH: 'bg-sev-high-bg text-sev-high-text border-sev-high-border',
  MEDIUM: 'bg-sev-medium-bg text-sev-medium-text border-sev-medium-border',
  LOW: 'bg-sev-low-bg text-sev-low-text border-sev-low-border'
}

const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? word : many}`

type AddState = 'adding' | 'added' | { error: string }

function SuggestionCard ({ suggestion: s, state, onAdd }: {
  suggestion: Suggestion
  state: AddState | undefined
  onAdd: () => void
}) {
  const busy = state === 'adding'
  const added = state === 'added'
  return (
    <li className="rounded-xl border border-brand-border bg-brand-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-base font-semibold text-brand-text break-words">{s.org}</h3>
        {SEVERITIES.filter(sev => s.severities[sev]).map(sev => (
          <span key={sev} className={`px-2 py-0.5 rounded border text-xs font-semibold ${SEVERITY_CLASS[sev]}`}>
            {s.severities[sev]} {sev.toLowerCase()}
          </span>
        ))}
        <button
          type="button"
          onClick={onAdd}
          disabled={busy || added}
          aria-label={`Add ${s.org} to My Software`}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-brand-link text-xs font-semibold text-brand-link-hover hover:bg-brand-banner disabled:opacity-60 disabled:cursor-default"
        >
          {added ? <CheckIcon sx={{ fontSize: 16 }} aria-hidden="true" /> : <AddIcon sx={{ fontSize: 16 }} aria-hidden="true" />}
          {added ? 'Added' : busy ? 'Adding…' : 'Add to My Software'}
        </button>
      </div>
      <p className="mt-1 text-sm text-brand-muted">
        {plural(s.package_count, 'package')} used by {plural(s.release_count, 'release')}
        {s.vulnerability_count > 0 && `, with ${plural(s.vulnerability_count, 'known vulnerability', 'known vulnerabilities')}`}
      </p>
      {typeof state === 'object' && (
        <p role="alert" className="mt-2 text-sm text-sev-critical-solid">{state.error}</p>
      )}
      <details className="mt-2 text-sm text-brand-text-soft">
        <summary className="cursor-pointer text-brand-link">Why this is suggested</summary>
        <dl className="mt-2 space-y-2">
          {([
            ['Repositories', s.repos.map(r => `${r.provider}/${r.owner}/${r.name}`), s.repos.length],
            ['Packages', s.packages, s.package_count],
            ['Used by', s.releases, s.release_count]
          ] as const).map(([label, items, total]) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd className="font-mono text-xs break-words">
                {items.map(item => <div key={item}>{item}</div>)}
                {total > items.length && <div>and {total - items.length} more</div>}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  )
}

export default function SuggestedOrganizationsPage () {
  useHideSidebarToggle(true)
  const { user, isLoading: authLoading } = useAuth()
  const [report, setReport] = useState<SuggestionReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [states, setStates] = useState<Record<string, AddState>>({})
  useWaitCursor(!!user && report === null && error === null)

  useEffect(() => {
    if (!user) {
      setReport(null)
      return
    }
    let cancelled = false
    setError(null)
    fetchSuggestions()
      .then(r => { if (!cancelled) setReport(r) })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to build the report') })
    return () => { cancelled = true }
  }, [user])

  const add = async (s: Suggestion, tracked: boolean) => {
    setStates(prev => ({ ...prev, [s.org]: 'adding' }))
    try {
      await addSuggestion(s, tracked)
      setStates(prev => ({ ...prev, [s.org]: 'added' }))
    } catch (e) {
      setStates(prev => ({ ...prev, [s.org]: { error: e instanceof Error ? e.message : 'Could not add' } }))
    }
  }

  const download = () => {
    if (!report) return
    const url = URL.createObjectURL(new Blob([suggestionsToCsv(report)], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'suggested-organizations.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const section = (title: string, help: string, items: Suggestion[], tracked: boolean, empty: string) => (
    <section>
      <h2 className="text-lg font-semibold text-brand-text">{title}</h2>
      <p className="text-sm text-brand-muted mb-3">{help}</p>
      {items.length === 0
        ? <p className="rounded-lg border border-dashed border-brand-border px-4 py-3 text-sm text-brand-text-soft">{empty}</p>
        : (
          <ul className="space-y-3">
            {items.map(s => (
              <SuggestionCard key={s.org} suggestion={s} state={states[s.org]} onAdd={() => add(s, tracked)} />
            ))}
          </ul>
          )}
    </section>
  )

  return (
    <main className="flex-1 overflow-y-auto bg-brand-bg w-full">
      <div className="max-w-4xl mx-auto px-6 py-6 space-y-6">
        <header className="flex flex-wrap items-center gap-4">
          <Link href="/?view=mine" className="flex items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
            <ArrowBackIcon sx={{ fontSize: 16 }} />
            My Software
          </Link>
          <h1 className="text-2xl font-bold text-brand-text flex items-center gap-3">
            <GroupAddIcon sx={{ fontSize: 32 }} className="text-brand-link-hover" aria-hidden="true" />
            Suggested Organizations
          </h1>
          {report && report.available.length + report.not_tracked.length > 0 && (
            <button type="button" onClick={download} className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-brand-border bg-brand-card text-sm font-semibold text-brand-text-soft hover:bg-brand-raised">
              <DownloadIcon sx={{ fontSize: 16 }} aria-hidden="true" />
              Download CSV
            </button>
          )}
        </header>

        {!authLoading && !user && (
          <p className="rounded-lg border border-dashed border-brand-border bg-brand-card px-4 py-6 text-sm text-brand-text-soft">
            Sign in to see suggestions for your software.
          </p>
        )}
        {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{error}</p>}
        {user && !report && !error && <p role="status" className="text-sm text-brand-muted">Reading the SBOMs in My Software…</p>}

        {user && report && (report.releases_analyzed === 0
          ? (
            <p className="rounded-lg border border-dashed border-brand-border bg-brand-card px-4 py-6 text-sm text-brand-text-soft">
              There are no releases in My Software to analyze yet. <Link href="/?view=discover" className="text-brand-link underline">Discover Software</Link> to add some.
            </p>
            )
          : (
            <>
              <p className="text-sm text-brand-text-soft">
                Based on the latest version of {plural(report.releases_analyzed, 'release')}.
                The SBOMs identify a source repository for {report.packages_mapped.toLocaleString('en-US')} of {plural(report.packages_total, 'package')};
                the rest are not covered by these suggestions.
                {report.releases_without_sbom > 0 && ` ${plural(report.releases_without_sbom, 'release')} had no SBOM.`}
              </p>
              {section('Ready to add', 'Already published in Ortelius, so vulnerability data is available now.',
                report.available, true, 'Nothing new: your SBOMs point to no published organization you are not already monitoring.')}
              {section('Not yet in Ortelius', 'Adding one registers the listed repositories for scanning. Data appears after the next scan.',
                report.not_tracked, false, 'No other source organizations were found.')}
              {report.not_tracked_total > report.not_tracked.length && (
                <p className="text-sm text-brand-muted">Showing the top {report.not_tracked.length} of {report.not_tracked_total}.</p>
              )}
            </>
            ))}
      </div>
    </main>
  )
}
