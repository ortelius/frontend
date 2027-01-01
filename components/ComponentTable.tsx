'use client'

// A product's components as compact rows, grouped by organization with the
// worst first. A row expands to the full vulnerability summary.

import React, { useState } from 'react'
import Link from 'next/link'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import RemoveCircleOutlinedIcon from '@mui/icons-material/RemoveCircleOutlined'
import { releaseExposure } from '@/components/ComponentCard'
import ExposureSummary, { formatCount, pluralize } from '@/components/ExposureSummary'
import { LATEST, type ProductRelease } from '@/lib/products'

type Counts = { total: number, critical: number, high: number }

const COLUMNS = 8
const TH = 'px-4 py-2 text-left text-xs font-bold uppercase tracking-wider text-brand-muted'
const TD = 'px-4 py-2 text-sm text-brand-text align-top'

const sinceDeployment = (r: ProductRelease): Counts | null => r.post_deployment
  ? { total: r.post_deployment.new_total, critical: r.post_deployment.new_critical, high: r.post_deployment.new_high }
  : null

const sincePublish = (r: ProductRelease): Counts | null => r.since_publish
  ? { total: r.since_publish.new_total, critical: r.since_publish.new_critical, high: r.since_publish.new_high }
  : null

const open = (r: ProductRelease): Counts => ({
  total: (r.critical ?? 0) + (r.high ?? 0) + (r.medium ?? 0) + (r.low ?? 0),
  critical: r.critical ?? 0,
  high: r.high ?? 0
})

const hasNew = (r: ProductRelease) => (sinceDeployment(r)?.total ?? 0) > 0 || (sincePublish(r)?.total ?? 0) > 0

// Compared left to right: new critical and high, any new, then what is open.
const rank = (r: ProductRelease) => {
  const d = sinceDeployment(r)
  const p = sincePublish(r)
  return [
    Math.max(d?.critical ?? 0, p?.critical ?? 0),
    Math.max(d?.high ?? 0, p?.high ?? 0),
    Math.max(d?.total ?? 0, p?.total ?? 0),
    open(r).critical, open(r).high, open(r).total
  ]
}

const worstFirst = (a: ProductRelease, b: ProductRelease) => {
  const x = rank(a)
  const y = rank(b)
  const i = x.findIndex((v, n) => v !== y[n])
  return i < 0 ? a.name.localeCompare(b.name) : y[i] - x[i]
}

function CountCell ({ counts, always }: { counts: Counts | null, always?: boolean }) {
  if (!counts) return <td className={`${TD} text-right text-brand-muted`}>–</td>
  const { total, critical, high } = counts
  const color = critical > 0 ? 'text-red-600' : high > 0 ? 'text-orange-600' : total === 0 ? 'text-green-600' : ''
  return (
    <td className={`${TD} text-right tabular-nums`}>
      <span className={`font-semibold ${color}`}>{formatCount(total)}</span>
      {(always || critical + high > 0) && (
        <span className="block text-xs text-brand-muted">{formatCount(critical)} critical · {formatCount(high)} high</span>
      )}
    </td>
  )
}

export default function ComponentTable ({ releases, reportScope, disabled, onRemove, selected, onSelect, readOnly }: {
  releases: ProductRelease[]
  reportScope: string // query string that scopes the exposure report
  disabled: boolean
  onRemove: (release: ProductRelease) => void
  selected: Set<string> // component names checked for an endpoint
  onSelect: (selected: Set<string>) => void
  readOnly?: boolean // a Viewer sees the figures but cannot change the stack
}) {
  const [closed, setClosed] = useState<Set<string>>(new Set()) // organizations
  const [expanded, setExpanded] = useState<Set<string>>(new Set()) // components

  const toggle = (set: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) =>
    set(prev => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })

  // Only components with a release have a version that can be deployed.
  const selectable = releases.filter(r => r.available).map(r => r.name)
  const allSelected = selectable.length > 0 && selectable.every(name => selected.has(name))
  const check = (name: string) => {
    const next = new Set(selected)
    if (!next.delete(name)) next.add(name)
    onSelect(next)
  }

  // Sorting before grouping puts the organization with the worst component first.
  const groups = new Map<string, ProductRelease[]>()
  for (const r of [...releases].sort(worstFirst)) {
    const org = r.org ?? (r.pending ? r.name.split('/')[0] : 'Unavailable')
    groups.set(org, [...(groups.get(org) ?? []), r])
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-brand-border bg-brand-card">
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-brand-border">
            <th scope="col" className={`${TH} w-8`}>
              <input
                type="checkbox" aria-label="Select all components" checked={allSelected} disabled={readOnly || selectable.length === 0}
                onChange={() => onSelect(new Set(allSelected ? [] : selectable))}
              />
            </th>
            <th scope="col" className={TH}>Component</th>
            <th scope="col" className={TH}>Version</th>
            <th scope="col" className={`${TH} text-right`}>Endpoints</th>
            <th scope="col" className={`${TH} text-right`}>New since deployment</th>
            <th scope="col" className={`${TH} text-right`}>New since publish</th>
            <th scope="col" className={`${TH} text-right`}>Open</th>
            <th scope="col" className={TH}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        {[...groups].map(([org, rows]) => {
          const groupOpen = !closed.has(org)
          const attention = rows.filter(hasNew).length
          return (
            <tbody key={org}>
              <tr className="border-b border-brand-border bg-brand-bg">
                <th scope="colgroup" colSpan={COLUMNS} className="px-2 py-1.5 text-left">
                  <button type="button" aria-expanded={groupOpen} onClick={() => toggle(setClosed, org)} className="flex items-center gap-1 text-sm font-semibold text-brand-text">
                    {groupOpen ? <ExpandMoreIcon sx={{ fontSize: 20 }} /> : <ChevronRightIcon sx={{ fontSize: 20 }} />}
                    {org}
                    <span className="font-normal text-brand-muted">
                      · {rows.length} {pluralize(rows.length, 'component', 'components')}
                      {attention > 0 && ` · ${attention} with new vulnerabilities`}
                    </span>
                  </button>
                </th>
              </tr>
              {groupOpen && rows.map(r => {
                const version = r.resolved_version ?? r.version
                const isOpen = expanded.has(r.name)
                return (
                  <React.Fragment key={r.name}>
                    <tr className="border-b border-brand-border hover:bg-brand-bg">
                      <td className={TD}>
                        {r.available && !readOnly && <input type="checkbox" aria-label={`Select ${r.name}`} checked={selected.has(r.name)} onChange={() => check(r.name)} />}
                      </td>
                      <td className={TD}>
                        <div className="flex items-center gap-1">
                          {r.available
                            ? (
                              <>
                                <button type="button" aria-expanded={isOpen} aria-label={`Vulnerability summary for ${r.name}`} onClick={() => toggle(setExpanded, r.name)} className="inline-flex text-brand-muted">
                                  {isOpen ? <ExpandMoreIcon sx={{ fontSize: 20 }} /> : <ChevronRightIcon sx={{ fontSize: 20 }} />}
                                </button>
                                <Link href={`/release/${encodeURIComponent(r.name)}?version=${encodeURIComponent(version)}&${reportScope}`} className="font-semibold text-brand-link hover:underline">
                                  {r.name}
                                </Link>
                              </>
                              )
                            : <span className="pl-6 text-brand-muted">{r.name}</span>}
                        </div>
                      </td>
                      {r.available
                        ? (
                          <>
                            <td className={`${TD} whitespace-nowrap`}>{version} <span className="text-brand-muted">{r.version === LATEST ? '(latest)' : '(pinned)'}</span></td>
                            <td className={`${TD} text-right tabular-nums`}>
                              {formatCount(r.synced_endpoint_count)}
                              {!!r.endpoint_names?.length && <span className="block text-xs text-brand-muted break-words">{r.endpoint_names.join(', ')}</span>}
                            </td>
                            <CountCell counts={sinceDeployment(r)} />
                            <CountCell counts={sincePublish(r)} />
                            <CountCell counts={open(r)} always />
                          </>
                          )
                        : (
                          <td colSpan={COLUMNS - 3} className={`${TD} text-brand-muted`}>
                            {r.pending ? 'Awaiting first scan. Figures appear once it has been imported.' : `${r.version} is no longer available`}
                          </td>
                          )}
                      <td className={`${TD} text-right`}>
                        {!readOnly && <button
                          type="button" onClick={() => onRemove(r)} disabled={disabled} aria-label={`Remove ${r.name} from this product`} title="Remove from this product"
                          className="inline-flex rounded p-0.5 text-red-700 hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          <RemoveCircleOutlinedIcon sx={{ fontSize: 18 }} aria-hidden="true" />
                        </button>}
                      </td>
                    </tr>
                    {r.available && isOpen && (
                      <tr className="border-b border-brand-border">
                        <td colSpan={COLUMNS} className="px-10 py-2">
                          <div className="max-w-md">
                            <ExposureSummary
                              data={releaseExposure(r)}
                              exposureHref={`/vulnerability-exposure-index?${reportScope}&project=${encodeURIComponent(r.name)}`}
                              openSubtitle={`In version ${version}`}
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}
