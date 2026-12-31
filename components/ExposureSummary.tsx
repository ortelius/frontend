'use client'

// The vulnerability summary shown on a software card, shared by the
// organization cards and the product component cards.

import { useShowDeployments } from '@/context/DeploymentsContext'
import React from 'react'
import Link from 'next/link'
import TaskAltIcon from '@mui/icons-material/TaskAlt'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import { getRelativeTime } from '@/lib/dataTransform'
import type { OrgAggregatedRelease } from '@/lib/types'

export const formatCount = (n: number | null | undefined) => (n ?? 0).toLocaleString('en-US')

export const pluralize = (n: number, singular: string, plural: string) => (n === 1 ? singular : plural)

export type ExposureData = Pick<OrgAggregatedRelease,
'post_deployment' | 'since_publish' | 'total_vulnerabilities' | 'critical_count' | 'high_count' |
'medium_count' | 'low_count' | 'synced_endpoint_count' | 'total_dependencies'>

// ── Exposure block (headline number + severity bar + legend) ─────────────────

type ExposureSegment = { key: string; label: string; color: string; count: number }

function ExposureBlock({
  title,
  subtitle,
  count,
  segments,
  available,
  emptyText,
  unavailableText,
  labelClass,
}: {
  title: string
  subtitle?: string
  count: number
  segments: ExposureSegment[]
  available: boolean
  emptyText: string
  unavailableText: string
  labelClass: string
}) {
  const color = segments[0]?.color ?? '#16a34a'
  const isEmpty = available && count === 0
  const headlineColor = !available ? '#9ca3af' : color
  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <span className="text-5xl font-light leading-none tabular-nums" style={{ color: headlineColor }}>
          {available ? formatCount(count) : '–'}
        </span>
        <div>
          <p className="text-base font-semibold text-gray-900 dark:text-[#f0f6fc] leading-tight">{title}</p>
          {subtitle && <p className={labelClass}>{subtitle}</p>}
        </div>
      </div>
      {!available ? (
        <div className="text-[12px] text-gray-500">{unavailableText}</div>
      ) : isEmpty ? (
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-green-600">
          <TaskAltIcon sx={{ fontSize: 18 }} />
          {emptyText}
        </div>
      ) : segments.length > 0 ? (
        <>
          <div
            className="flex h-2 gap-0.5 rounded-full overflow-hidden"
            role="img"
            aria-label={segments.map(s => `${s.count} ${s.label}`).join(', ')}
          >
            {segments.map(seg => (
              <div key={seg.key} style={{ flexGrow: seg.count, flexBasis: 0, minWidth: 6, backgroundColor: seg.color }} />
            ))}
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 mt-2 text-[12px] text-gray-600 dark:text-brand-text-soft tabular-nums">
            {segments.map(seg => (
              <span key={seg.key} className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: seg.color }} aria-hidden="true" />
                {formatCount(seg.count)} {seg.label}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="text-[12px] text-gray-500">Severity breakdown unavailable</div>
      )}
    </div>
  )
}

/** The card's call to action. Exported so a card can show it while its figures load. */
export function DetailsLink ({ href, label }: { href: string, label: string }) {
  return (
    <div className="py-3 border-t border-brand-border dark:border-brand-border">
      <Link
        href={href}
        onClick={e => e.stopPropagation()}
        className="relative z-10 flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold bg-gray-900 dark:bg-brand-inset text-white! hover:opacity-90 focus-visible:ring-2 focus-visible:ring-brand-link"
      >
        {label}
        <ArrowForwardIcon sx={{ fontSize: 16 }} />
      </Link>
    </div>
  )
}

export default function ExposureSummary ({ data, exposureHref, openSubtitle = 'Across all published releases', linkLabel = 'View Vulnerability Details' }: {
  data: ExposureData
  exposureHref: string // the vulnerability details for this card
  openSubtitle?: string
  linkLabel?: string
}) {
  // Post-deployment figures (data.post_deployment) need synced endpoints, so
  // they are missing for open-source projects; those rows show "–" or fall back
  // to the since-publish figures, which only need the release's build date.
  const showDeployments = useShowDeployments()
  const pd = data.post_deployment
  const hasPD = pd != null
  const deployCount = pd?.new_total ?? 0
  const deploySegments = hasPD
    ? [
        { key: 'critical', label: 'Critical', color: '#E24B4A', count: pd.new_critical },
        { key: 'high', label: 'High', color: '#D85A30', count: pd.new_high },
        { key: 'medium', label: 'Medium', color: '#EF9F27', count: pd.new_medium },
        { key: 'low', label: 'Low', color: '#378ADD', count: pd.new_low },
      ].filter(seg => seg.count > 0)
    : []
  const sp = data.since_publish
  const hasSince = sp != null
  const lastPublished = (showDeployments ? pd?.last_deployment : undefined) ?? sp?.last_published
  const oldestUnresolvedDays = pd?.oldest_unresolved_days ?? sp?.oldest_unresolved_days
  const sinceCount = sp?.new_total ?? 0
  const sinceSegments = hasSince
    ? [
        { key: 'critical', label: 'Critical', color: '#E24B4A', count: sp.new_critical },
        { key: 'high', label: 'High', color: '#D85A30', count: sp.new_high },
        { key: 'medium', label: 'Medium', color: '#EF9F27', count: sp.new_medium },
        { key: 'low', label: 'Low', color: '#378ADD', count: sp.new_low },
      ].filter(seg => seg.count > 0)
    : []
  const allCount = data.total_vulnerabilities
  const allSegments = [
    { key: 'critical', label: 'Critical', color: '#E24B4A', count: data.critical_count },
    { key: 'high', label: 'High', color: '#D85A30', count: data.high_count },
    { key: 'medium', label: 'Medium', color: '#EF9F27', count: data.medium_count },
    { key: 'low', label: 'Low', color: '#378ADD', count: data.low_count },
  ].filter(seg => seg.count > 0)

  const dash = '–'
  const numberOrDash = (n: number | null | undefined) => (n == null ? dash : formatCount(n))

  const dividerClass = 'border-t border-brand-border dark:border-brand-border'
  const labelClass = 'text-sm text-gray-500 dark:text-brand-muted'
  const valueClass = 'text-sm font-semibold text-gray-900 dark:text-[#f0f6fc] tabular-nums'

  return (
    <div className="flex flex-col flex-1">
      <DetailsLink href={exposureHref} label={linkLabel} />

      {/* ── Exposure: new since last publish, then across all releases ── */}
      <div className={`pt-4 pb-4 ${dividerClass}`}>
        <p className="text-xs font-semibold tracking-wide uppercase text-gray-500 dark:text-brand-muted mb-3">
          Vulnerability Summary
        </p>
        {showDeployments && <ExposureBlock
          title="Post-Deployment Vulnerabilities"
          count={deployCount}
          segments={deploySegments}
          available={hasPD}
          emptyText="No new vulnerabilities since deployment"
          unavailableText="No deployments synced yet"
          labelClass={labelClass}
        />}
        <div className={showDeployments ? 'mt-5' : ''}>
          <ExposureBlock
            title="Post-Published Release Vulnerabilities"
            count={sinceCount}
            segments={sinceSegments}
            available={hasSince}
            emptyText="No new vulnerabilities since publish"
            unavailableText="No build date for this release"
            labelClass={labelClass}
          />
        </div>
        <div className="mt-5">
          <ExposureBlock
            title="Open vulnerabilities"
            subtitle={openSubtitle}
            count={allCount}
            segments={allSegments}
            available
            emptyText="No known vulnerabilities"
            unavailableText=""
            labelClass={labelClass}
          />
        </div>
      </div>

      {/* ── Exploited / impacted / fixable ── */}
      <div className={`grid ${showDeployments ? 'grid-cols-3' : 'grid-cols-2'} gap-3 py-4 ${dividerClass}`}>
        <div title="Vulnerabilities on CISA's Known Exploited Vulnerabilities list">
          <p className={labelClass}>Known exploited</p>
          <p className="text-2xl font-medium tabular-nums text-red-600 dark:text-red-500">
            {numberOrDash(pd?.known_exploited)}
          </p>
        </div>
        {showDeployments && <div title="Deployment endpoints affected by newly reported vulnerabilities">
          <p className={labelClass}>Impacted endpoints</p>
          <p className="text-2xl font-medium tabular-nums text-gray-900 dark:text-[#f0f6fc]">
            {pd?.impacted_endpoints == null
              ? dash
              : `${formatCount(pd.impacted_endpoints)} of ${formatCount(data.synced_endpoint_count)}`}
          </p>
        </div>}
        <div title="Vulnerabilities that have a fixed version available">
          <p className={labelClass}>Fixes available</p>
          <p className="text-2xl font-medium tabular-nums text-green-600 dark:text-green-500">
            {numberOrDash(pd?.fixes_available)}
          </p>
        </div>
      </div>

      {/* ── Detail rows ── */}
      <div className={`py-3 space-y-3 ${dividerClass}`}>
        <div className="flex items-center justify-between gap-3">
          <span className={labelClass}>{showDeployments ? 'Last Deployment or Publish' : 'Last Publish'}</span>
          <span className={valueClass}>{lastPublished ? getRelativeTime(lastPublished) : dash}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className={labelClass}>Oldest unresolved new CVE</span>
          <span className={valueClass}>
            {oldestUnresolvedDays == null
              ? dash
              : `${formatCount(oldestUnresolvedDays)} ${pluralize(oldestUnresolvedDays, 'day', 'days')}`}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className={labelClass}>Tracked dependencies</span>
          <span className={valueClass}>{formatCount(data.total_dependencies)}</span>
        </div>
      </div>

    </div>
  )
}
