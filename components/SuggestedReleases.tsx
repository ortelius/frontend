'use client'

// Laid out like the Suggested Organizations report (app/suggested-organizations).
import React, { useEffect, useState } from 'react'
import AddIcon from '@mui/icons-material/Add'
import CheckIcon from '@mui/icons-material/Check'
import {
  fetchProductSuggestions, LATEST,
  type ProductSuggestions, type SuggestedRelease
} from '@/lib/products'
import { addSuggestion } from '@/lib/suggestions'

const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const
const SEVERITY_CLASS = {
  critical: 'bg-sev-critical-bg text-sev-critical-text border-sev-critical-border',
  high: 'bg-sev-high-bg text-sev-high-text border-sev-high-border',
  medium: 'bg-sev-medium-bg text-sev-medium-text border-sev-medium-border',
  low: 'bg-sev-low-bg text-sev-low-text border-sev-low-border'
}
const ACTION = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-brand-link text-xs font-semibold text-brand-link-hover hover:bg-brand-banner disabled:opacity-60 disabled:cursor-default'

const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? word : many}`

type AddState = 'adding' | 'added' | { error: string }

function Card ({ suggestion: s, children, note }: {
  suggestion: SuggestedRelease
  children: React.ReactNode // the card's actions
  note?: React.ReactNode
}) {
  return (
    <li className="rounded-xl border border-brand-border bg-brand-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-base font-semibold text-brand-text break-words">{s.name}</h3>
        {SEVERITIES.filter(sev => s[sev]).map(sev => (
          <span key={sev} className={`px-2 py-0.5 rounded border text-xs font-semibold ${SEVERITY_CLASS[sev]}`}>
            {s[sev]} {sev}
          </span>
        ))}
        <div className="ml-auto flex items-center gap-2">{children}</div>
      </div>
      <p className="mt-1 text-sm text-brand-muted">
        {s.package_count > 0
          ? `${plural(s.package_count, 'package')} used by ${plural(s.used_by.length, 'component')}` +
            (s.vulnerability_count > 0 ? `, with ${plural(s.vulnerability_count, 'known vulnerability', 'known vulnerabilities')}` : '') +
            (s.sbom_version ? `. You are using version ${s.sbom_version}.` : '')
          : `A project within an organization already added: ${s.org}`}
      </p>
      {note}
      {s.package_count > 0 && (
        <details open className="mt-2 text-sm text-brand-text-soft">
          <summary className="cursor-pointer text-brand-link">Why this is suggested</summary>
          <dl className="mt-2 space-y-2">
            {([['Packages', s.packages, s.package_count], ['Used by', s.used_by, s.used_by.length]] as const).map(([label, items, total]) => (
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
      )}
    </li>
  )
}

interface Props {
  productKey: string
  contents: string // changes whenever the product's releases do
  disabled: boolean
  onAdd: (release: { name: string, version: string }) => void
  onTrack: (name: string) => Promise<void> // adds a repository still to be scanned
}

export default function SuggestedReleases ({ productKey, contents, disabled, onAdd, onTrack }: Props) {
  const [report, setReport] = useState<ProductSuggestions | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [states, setStates] = useState<Record<string, AddState>>({})

  // Re-evaluate from the SBOMs every time the product's releases change.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchProductSuggestions(productKey)
      .then(r => { if (!cancelled) setReport(r) })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load suggestions') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [productKey, contents])

  // A repository with no release yet is registered for scanning, the same way
  // Suggested Organizations does it, and then added to the product.
  const register = async (s: SuggestedRelease) => {
    setStates(prev => ({ ...prev, [s.name]: 'adding' }))
    const [owner, name] = s.name.split('/')
    try {
      await addSuggestion({
        org: owner, repos: [{ provider: s.provider, owner, name }],
        package_count: 0, packages: [], release_count: 0, releases: [], vulnerability_count: 0, severities: {}
      }, false)
      await onTrack(s.name)
      setStates(prev => ({ ...prev, [s.name]: 'added' }))
    } catch (e) {
      setStates(prev => ({ ...prev, [s.name]: { error: e instanceof Error ? e.message : 'Could not add' } }))
    }
  }

  const section = (title: string, help: string, empty: string, items: React.ReactNode[]) => (
    <div>
      <h3 className="text-lg font-semibold text-brand-text">{title}</h3>
      <p className="text-sm text-brand-muted mb-3">{help}</p>
      {items.length === 0
        ? <p className="rounded-lg border border-dashed border-brand-border px-4 py-3 text-sm text-brand-text-soft">{empty}</p>
        : <ul className="space-y-3">{items}</ul>}
    </div>
  )

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-brand-text">Suggested Additions to Your Product Tech Stack</h2>
        <p className="mt-1 max-w-3xl text-brand-text-soft">
          Build a complete view of your product&apos;s tech stack by adding the public and private software it depends on. Monitor newly disclosed vulnerabilities across your entire stack in one place.
        </p>
      </div>
      {loading && <p role="status" className="text-sm text-brand-muted">Reading the SBOMs in this product…</p>}
      {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{error}</p>}
      {report && !error && (
        <>
          <p className="text-sm text-brand-text-soft">
            Suggestions are based on {plural(report.releases_analyzed, 'component')} in your tech stack.
            Source repositories were identified for {report.packages_mapped.toLocaleString('en-US')} of {plural(report.packages_total, 'package')} in the associated SBOMs.
            Packages without identified source repositories are not included in these recommendations.
            {report.releases_without_sbom > 0 && ` ${plural(report.releases_without_sbom, 'component')} had no SBOM.`}
          </p>
          {section('Ready to Add', "These public and private components are already tracked in the Ortelius Digital Twin. Add them to your product's tech stack for immediate access to vulnerability data.", 'Nothing new to add.',
            report.available.map(s => {
              const version = picked[s.name] ?? (s.sbom_version || LATEST)
              return (
                <Card key={s.name} suggestion={s}>
                  <select
                    className="rounded-md border border-brand-border bg-brand-card px-2 py-1 text-xs text-brand-text"
                    value={version} aria-label={`Version of ${s.name}`}
                    onChange={e => setPicked(prev => ({ ...prev, [s.name]: e.target.value }))}
                  >
                    <option value={LATEST}>{LATEST}</option>
                    {s.versions.map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                  <button type="button" className={ACTION} disabled={disabled || loading} onClick={() => onAdd({ name: s.name, version })}>
                    <AddIcon sx={{ fontSize: 16 }} aria-hidden="true" />
                    Add to product
                  </button>
                </Card>
              )
            }))}
          {Object.entries(states).some(([, state]) => state === 'added') && (
            <p role="status" className="rounded-lg border border-brand-border bg-brand-banner px-4 py-3 text-sm text-brand-text">
              Added to your tech stack: {Object.keys(states).filter(name => states[name] === 'added').join(', ')}. Each shows as &quot;Awaiting first scan&quot; in the table above until its data has been imported.
            </p>
          )}
          {section('Expand Your Tech Stack Coverage', 'The following organizations provide software your tech stack relies on but are not yet tracked in the Ortelius Digital Twin. Add them to begin monitoring for newly disclosed vulnerabilities.', 'No other source repositories were found.',
            report.not_tracked.map(s => {
              const state = states[s.name]
              return (
                <Card
                  key={s.name} suggestion={s}
                  note={typeof state === 'object' && <p role="alert" className="mt-2 text-sm text-sev-critical-solid">{state.error}</p>}
                >
                  <button type="button" className={ACTION} disabled={state === 'adding' || state === 'added'} onClick={() => { void register(s) }}>
                    {state === 'added' ? <CheckIcon sx={{ fontSize: 16 }} aria-hidden="true" /> : <AddIcon sx={{ fontSize: 16 }} aria-hidden="true" />}
                    {state === 'added' ? 'Added' : state === 'adding' ? 'Adding…' : 'Add to tech stack and start monitoring'}
                  </button>
                </Card>
              )
            }))}
          {report.not_tracked_total > report.not_tracked.length && (
            <p className="text-sm text-brand-muted">Showing the top {report.not_tracked.length} of {report.not_tracked_total}.</p>
          )}
        </>
      )}
    </section>
  )
}
