'use client'

import { useWaitCursor } from '@/context/WaitCursorContext'
import React, { Suspense, useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import Toast from '@/components/Toast'
import { graphqlQuery, GET_ORG_AGGREGATED_RELEASES } from '@/lib/graphql'
import { GetOrgAggregatedReleasesResponse, OrgAggregatedRelease } from '@/lib/types'
import { useOrg } from '@/context/OrgContext'
import { useAuth } from '@/context/AuthContext'
import MainLayoutWrapper from '@/components/MainLayoutWrapper'
import { fetchFavoriteOrgs, toggleFavoriteOrgOnServer } from '@/lib/favorites'
import { getPendingOrgImports, clearPendingOrgImport } from '@/lib/pendingImports'
import { getRelativeTime } from '@/lib/dataTransform'

// Icons
import BusinessIcon from '@mui/icons-material/Business'
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty'
import AddIcon from '@mui/icons-material/Add'
import RemoveCircleOutlinedIcon from '@mui/icons-material/RemoveCircleOutlined'
import LayersIcon from '@mui/icons-material/Layers'
import ExploreIcon from '@mui/icons-material/Explore'
import SettingsIcon from '@mui/icons-material/Settings'
import TaskAltIcon from '@mui/icons-material/TaskAlt'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'

// endpoint_type_counts is supplied by the backend once the scanner fix lands.
// Each entry is { label: string, count: number } e.g. { label: "kubernetes", count: 12 }.

// ── Helpers ──────────────────────────────────────────────────────────────────

const formatCount = (n: number | null | undefined) => (n ?? 0).toLocaleString('en-US')

const pluralize = (n: number, singular: string, plural: string) => (n === 1 ? singular : plural)

// Up to two initials for the card avatar: "Bastien-Lup" -> "BL", "curl" -> "CU"
const orgInitials = (name: string) => {
  const parts = (name || 'Library').split(/[\s\-_.]+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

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

// ── Org card ─────────────────────────────────────────────────────────────────

function OrgCard({
  org,
  onClick,
  isMonitoring,
  onToggleMonitoring,
  onSettingsClick,
}: {
  org: OrgAggregatedRelease
  onClick: () => void
  isMonitoring: boolean
  onToggleMonitoring: (orgName: string) => void
  onSettingsClick?: (orgName: string) => void
}) {
  const isImportPending = org.import_pending === true
  const isPending = org.pending_scan === true || isImportPending
  // Org logo = the GitHub avatar for the org; fall back to initials if it fails to load.
  const [logoFailed, setLogoFailed] = useState(false)
  const logoUrl = org.org_name ? `https://github.com/${encodeURIComponent(org.org_name)}.png?size=80` : null

  // Post-deployment figures (org.post_deployment) need synced endpoints, so
  // they are missing for open-source projects; those rows show "–" or fall back
  // to the since-publish figures, which only need the release's build date.
  const pd = org.post_deployment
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
  const sp = org.since_publish
  const hasSince = sp != null
  const lastPublished = pd?.last_deployment ?? sp?.last_published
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
  const allCount = org.total_vulnerabilities
  const allSegments = [
    { key: 'critical', label: 'Critical', color: '#E24B4A', count: org.critical_count },
    { key: 'high', label: 'High', color: '#D85A30', count: org.high_count },
    { key: 'medium', label: 'Medium', color: '#EF9F27', count: org.medium_count },
    { key: 'low', label: 'Low', color: '#378ADD', count: org.low_count },
  ].filter(seg => seg.count > 0)

  const dash = '–'
  const numberOrDash = (n: number | null | undefined) => (n == null ? dash : formatCount(n))

  const dividerClass = 'border-t border-brand-border dark:border-brand-border'
  const labelClass = 'text-sm text-gray-500 dark:text-brand-muted'
  const valueClass = 'text-sm font-semibold text-gray-900 dark:text-[#f0f6fc] tabular-nums'

  // The whole card is the click target; nested buttons (monitoring, settings)
  // handle their own events, so only react to keys pressed on the card itself.
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onClick()
    }
  }

  return (
    <div
      onClick={onClick}
      onKeyDown={isPending ? undefined : handleKeyDown}
      role={isPending ? undefined : 'link'}
      tabIndex={isPending ? undefined : 0}
      className={`bg-brand-card rounded-xl border shadow-sm p-5 transition flex flex-col ${
        isPending
          ? 'border-brand-border dark:border-blue-900/50 opacity-75 cursor-default'
          : 'border-brand-border dark:border-brand-border hover:border-gray-300 dark:hover:border-[#484f58] hover:shadow-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-link'
      }`}
    >
      {/* ── Card header ── */}
      <div className="flex items-start justify-between pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-11 w-11 rounded-lg flex items-center justify-center flex-shrink-0 text-[14px] font-semibold ${
              isPending ? 'bg-brand-banner text-brand-link' : 'bg-brand-banner text-brand-link'
            }`}
            aria-hidden="true"
          >
            {logoUrl && !logoFailed ? (
              <img
                src={logoUrl}
                alt=""
                width={44}
                height={44}
                loading="lazy"
                onError={() => setLogoFailed(true)}
                className="h-11 w-11 rounded-lg object-cover"
              />
            ) : (
              orgInitials(org.org_name)
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="font-semibold text-gray-900 dark:text-[#f0f6fc] text-lg truncate">{org.org_name || 'Library'}</h3>
              {org.org_name && (
                <a
                  href={`https://github.com/${encodeURIComponent(org.org_name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs font-medium text-brand-link hover:text-brand-link-hover hover:underline flex-shrink-0"
                >
                  Git Repo
                </a>
              )}
            </div>
            <p className={labelClass}>
              {isImportPending
                ? 'Waiting on import…'
                : isPending
                  ? 'Queued for scan'
                  : `${formatCount(org.total_releases)} tracked ${pluralize(org.total_releases, 'release', 'releases')} · ${formatCount(org.synced_endpoint_count)} live ${pluralize(org.synced_endpoint_count, 'endpoint', 'endpoints')}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0 ml-2">
          {/* Org settings — only for non-pending orgs with a settings handler */}
          {!isPending && onSettingsClick && (
            <button
              onClick={(e) => { e.stopPropagation(); onSettingsClick(org.org_name) }}
              title="Org settings"
              aria-label="Org settings"
              className="p-1 rounded hover:bg-gray-100 dark:hover:bg-brand-raised transition-colors text-gray-400 hover:text-gray-600"
            >
              <SettingsIcon sx={{ fontSize: 18 }} />
            </button>
          )}
          {/* Monitoring toggle — requires login; gated in the parent's handler.
              Hidden for import-pending placeholders since the org doesn't
              exist as a real backend record yet to monitor. State is conveyed
              by icon + text + aria-pressed, never by color alone. */}
          {!isImportPending && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleMonitoring(org.org_name) }}
              title={isMonitoring
                ? 'This software is included in My Software. Select to stop monitoring it.'
                : 'Add this software to My Software to track newly disclosed vulnerabilities.'}
              aria-label={isMonitoring
                ? `Stop monitoring ${org.org_name}`
                : `Start monitoring ${org.org_name}`}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors ${
                isMonitoring
                  ? 'border-red-400 text-red-700 bg-transparent hover:bg-red-50 dark:border-red-500/60 dark:text-red-400 dark:hover:bg-red-950/30'
                  : 'border-brand-link text-brand-link-hover bg-transparent hover:bg-brand-banner dark:border-brand-link dark:text-brand-link dark:hover:bg-brand-raised'
              }`}
            >
              {isMonitoring ? (
                <RemoveCircleOutlinedIcon sx={{ fontSize: 16 }} aria-hidden="true" />
              ) : (
                <AddIcon sx={{ fontSize: 16 }} aria-hidden="true" />
              )}
              <span>{isMonitoring ? 'Stop Monitoring' : 'Start Monitoring'}</span>
            </button>
          )}
        </div>
      </div>

      {isImportPending ? (
        <div className={`space-y-3 pt-4 ${dividerClass}`}>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-banner border border-brand-border w-fit">
            <HourglassEmptyIcon sx={{ fontSize: 14 }} className="text-brand-link animate-pulse" />
            <span className="text-xs font-medium text-brand-link-hover">Waiting on import…</span>
          </div>
          <p className="text-xs text-gray-400">
            Imports run about every 15 minutes. This card will fill in with real data automatically
            once this org has been picked up — no need to refresh.
          </p>
        </div>
      ) : isPending ? (
        <div className={`space-y-3 pt-4 ${dividerClass}`}>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-banner border border-brand-border w-fit">
            <HourglassEmptyIcon sx={{ fontSize: 14 }} className="text-brand-link animate-pulse" />
            <span className="text-xs font-medium text-brand-link-hover">Awaiting first scan</span>
          </div>
          <p className="text-xs text-gray-400">
            The scanner will pick up this repository within the next scan cycle (~10 min).
            Vulnerability data will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="flex flex-col flex-1">
          {/* ── Exposure: new since last publish, then across all releases ── */}
          <div className={`pt-4 pb-4 ${dividerClass}`}>
            <p className="text-xs font-semibold tracking-wide uppercase text-gray-500 dark:text-brand-muted mb-3">
              Vulnerability Exposure
            </p>
            <ExposureBlock
              title="Post-Deployment Vulnerabilities"
              count={deployCount}
              segments={deploySegments}
              available={hasPD}
              emptyText="No new vulnerabilities since deployment"
              unavailableText="No deployments synced yet"
              labelClass={labelClass}
            />
            <div className="mt-5">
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
                subtitle="Across all published releases"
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
          <div className={`grid grid-cols-3 gap-3 py-4 ${dividerClass}`}>
            <div title="Vulnerabilities on CISA's Known Exploited Vulnerabilities list">
              <p className={labelClass}>Known exploited</p>
              <p className="text-2xl font-medium tabular-nums text-red-600 dark:text-red-500">
                {numberOrDash(pd?.known_exploited)}
              </p>
            </div>
            <div title="Deployment endpoints affected by newly reported vulnerabilities">
              <p className={labelClass}>Impacted endpoints</p>
              <p className="text-2xl font-medium tabular-nums text-gray-900 dark:text-[#f0f6fc]">
                {pd?.impacted_endpoints == null
                  ? dash
                  : `${formatCount(pd.impacted_endpoints)} of ${formatCount(org.synced_endpoint_count)}`}
              </p>
            </div>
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
              <span className={labelClass}>Last Deployment or Publish</span>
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
              <span className={valueClass}>{formatCount(org.total_dependencies)}</span>
            </div>
          </div>

          {/* ── Call to action (the whole card is also clickable) ── */}
          <div className="mt-auto pt-2">
            <div className="flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold bg-gray-900 dark:bg-brand-inset text-white!">
              View vulnerability exposure
              <ArrowForwardIcon sx={{ fontSize: 16 }} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

function ProjectsPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { setSelectedOrg } = useOrg()
  const { user, isLoading: authLoading } = useAuth()
  const [data, setData] = useState<OrgAggregatedRelease[]>([])
  // Org names added via Add Project that haven't shown up in `data` yet —
  // rendered as "Waiting on import..." placeholders. See lib/pendingImports.ts.
  const [pendingOrgNames, setPendingOrgNames] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  useWaitCursor(loading)
  const [error, setError] = useState<string | null>(null)
  const [favorites, setFavorites] = useState<string[]>([])
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const [filters, setFilters] = useState({
    vulnerabilityScore: [] as string[],
    openssfScore: [] as string[],
    name: '',
    orgVisibility: ['myOrgs', 'favorites', 'public'] as string[],
  })

  const isLoggedIn = !!user

  // My Software is the default landing view for signed-in users; Discover
  // Software is the shared catalog and the only view for signed-out visitors.
  const requestedView = searchParams.get('view')
  const view: 'mine' | 'discover' = !isLoggedIn
    ? 'discover'
    : requestedView === 'discover' ? 'discover' : 'mine'

  // Clear the org selection on arrival here, not on the way out via
  // TopNavigation's "Switch Org" link. Clearing it there fired while
  // Dashboard was still mounted, re-triggering its selectedOrg-dependent
  // fetch effects with a null/empty org -- the most expensive query shape
  // on the backend (scans across all orgs instead of one). This page's own
  // fetch below depends on [user], not selectedOrg, so resetting it here is
  // safe and has no equivalent side effect.
  useEffect(() => {
    setSelectedOrg(null)
  }, [])

  // Load the user's monitored software (stored server-side as favorite orgs)
  // once logged in. Logged-out users have nothing to load — leave the list empty
  // rather than calling an endpoint that requires auth.
  useEffect(() => {
    if (!isLoggedIn) {
      setFavorites([])
      return
    }
    fetchFavoriteOrgs().then(setFavorites)
  }, [isLoggedIn])

  // "Monitoring" is the user-facing name for the existing favorite-orgs list.
  // Stopping monitoring only changes this user's own list; the shared catalog,
  // vulnerability data and other users are untouched.
  // Org awaiting OK/Cancel confirmation before it is removed from My Software.
  const [confirmRemoveOrg, setConfirmRemoveOrg] = useState<string | null>(null)

  // Adding is immediate; removing asks for confirmation first.
  const handleMonitoringClick = (orgName: string) => {
    if (favorites.includes(orgName)) {
      setConfirmRemoveOrg(orgName)
    } else {
      handleToggleMonitoring(orgName)
    }
  }

  const handleToggleMonitoring = async (orgName: string) => {
    if (!isLoggedIn) {
      setToastMessage('Sign in to add software to My Software')
      return
    }

    // Optimistic update — flip locally first, then confirm with the server.
    const wasMonitoring = favorites.includes(orgName)
    setFavorites(prev =>
      wasMonitoring ? prev.filter(o => o !== orgName) : [...prev, orgName]
    )

    try {
      let serverFavorites = await toggleFavoriteOrgOnServer(orgName)
      // The server call is a toggle that removes only the first match. If the
      // stored list somehow holds duplicates of this org, it would still read
      // as monitored after one removal, so keep removing until it's gone.
      for (let i = 0; wasMonitoring && serverFavorites.includes(orgName) && i < 5; i++) {
        serverFavorites = await toggleFavoriteOrgOnServer(orgName)
      }
      if (wasMonitoring && serverFavorites.includes(orgName)) {
        throw new Error(`${orgName} is still in the monitored list after removal`)
      }
      setFavorites(serverFavorites)
      setToastMessage(
        wasMonitoring
          ? `${orgName} has been removed from My Software.`
          : `${orgName} has been added to My Software.`
      )
    } catch (err) {
      console.error('Failed to update monitoring:', err)
      // Roll back the optimistic change on failure
      setFavorites(prev =>
        wasMonitoring ? [...prev, orgName] : prev.filter(o => o !== orgName)
      )
      setToastMessage('Could not update My Software — please try again')
    }
  }

  const fetchProjects = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) setLoading(true)
      const response = await graphqlQuery<GetOrgAggregatedReleasesResponse>(
        GET_ORG_AGGREGATED_RELEASES,
        { severity: 'NONE' }
      )
      const realData = response.orgAggregatedReleases
      setData(realData)

      // Reconcile client-tracked pending imports against the real data —
      // once an org shows up here (even still awaiting its first scan),
      // the placeholder has done its job and can be cleared.
      const realNames = new Set(realData.map(o => o.org_name.toLowerCase()))
      const stillPending = getPendingOrgImports().filter(name => {
        const resolved = realNames.has(name.toLowerCase())
        if (resolved) clearPendingOrgImport(name)
        return !resolved
      })
      setPendingOrgNames(stillPending)
    } catch (err) {
      console.error('Error fetching projects:', err)
      setError('Failed to load projects')
    } finally {
      if (!opts?.silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchProjects()
  }, [user, fetchProjects])

  // While anything is still pending, poll in the background so placeholders
  // resolve into real data on their own — imports run ~every 15 min, so
  // there's no need to make the person refresh to see progress.
  useEffect(() => {
    if (pendingOrgNames.length === 0) return
    const interval = setInterval(() => fetchProjects({ silent: true }), 60000)
    return () => clearInterval(interval)
  }, [pendingOrgNames.length, fetchProjects])

  const handleOrgClick = (orgName: string, isPending: boolean) => {
    if (isPending) return
    setSelectedOrg(orgName)
    router.push('/releases')
  }

  const showMyOrgs = filters.orgVisibility.includes('myOrgs')
  const showFavorites = filters.orgVisibility.includes('favorites')
  const showPublic = filters.orgVisibility.includes('public')

  // Synthetic cards for orgs added via Add Project that haven't shown up in
  // the real data yet (see lib/pendingImports.ts). Filtered against `data`
  // as a belt-and-suspenders check in case reconciliation hasn't run yet.
  const realOrgNames = new Set(data.map(o => o.org_name.toLowerCase()))
  const pendingPlaceholders: OrgAggregatedRelease[] = pendingOrgNames
    .filter(name => !realOrgNames.has(name.toLowerCase()))
    .map(name => ({
      org_name: name,
      total_releases: 0,
      total_versions: 0,
      total_vulnerabilities: 0,
      critical_count: 0,
      high_count: 0,
      medium_count: 0,
      low_count: 0,
      max_severity_score: null,
      total_dependencies: 0,
      synced_endpoint_count: 0,
      import_pending: true,
    }))

  const combinedData = [...pendingPlaceholders, ...data]

  const filteredData = combinedData.filter(org => {
    const isPending = org.pending_scan === true || org.import_pending === true
    const isMyOrg = (user?.orgs?.includes(org.org_name) || isPending)
    const isFavorited = favorites.includes(org.org_name)
    const isPublicOnly = !isMyOrg

    // My Software: monitored software plus software the user owns/manages.
    // Discover Software: the shared catalog, narrowed by the View filter.
    const visibilityMatch = view === 'mine'
      ? (isMyOrg || isFavorited)
      : (isMyOrg && showMyOrgs) ||
        (isFavorited && showFavorites) ||
        (isPublicOnly && showPublic)

    if (!visibilityMatch) return false

    if (filters.name && !org.org_name.toLowerCase().includes(filters.name.toLowerCase())) {
      return false
    }

    if (filters.vulnerabilityScore.length > 0) {
      const hasNoVulnerabilities = org.total_vulnerabilities === 0
      const matchesSeverity = filters.vulnerabilityScore.some(sev => {
        if (sev === 'clean') return hasNoVulnerabilities
        if (sev === 'critical') return org.critical_count > 0
        if (sev === 'high') return org.high_count > 0
        if (sev === 'medium') return org.medium_count > 0
        if (sev === 'low') return org.low_count > 0
        return false
      })
      if (!matchesSeverity) return false
    }

    return true
  })

  // No views checked at all (My Orgs / My Software / Public all unchecked) is a
  // distinct empty state from "views are checked, but nothing matched" —
  // the former needs the user to pick a view, the latter needs them to relax
  // a filter or go start monitoring software.
  const noViewsSelected = view === 'discover' && !showMyOrgs && !showFavorites && !showPublic

  // Onboarding: nothing monitored and nothing owned yet.
  const hasNoSoftware = view === 'mine' && !loading && !authLoading &&
    !combinedData.some(org =>
      favorites.includes(org.org_name) ||
      user?.orgs?.includes(org.org_name) ||
      org.pending_scan === true ||
      org.import_pending === true
    )

  return (
    <div className="flex w-full">
      <Sidebar
        filters={filters}
        setFilters={setFilters}
        selectedCategory="orgs"
        isLoggedIn={isLoggedIn}
        hideOrgVisibility={view === 'mine'}
      />
      <MainLayoutWrapper backgroundClassName="bg-brand-bg">
        <div className="px-6 py-6 min-h-full">
          <div className="mb-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
                {view === 'mine'
                  ? <LayersIcon sx={{ fontSize: 36 }} className="text-brand-link-hover" aria-hidden="true" />
                  : <ExploreIcon sx={{ fontSize: 36 }} className="text-brand-link-hover" aria-hidden="true" />}
                <span>{view === 'mine' ? 'My Software' : 'Discover Software'}</span>
              </h1>
              <p className="text-gray-600 mt-1 max-w-3xl">
                {view === 'mine'
                  ? "Monitor the open-source packages, components and internal applications you rely on for newly disclosed vulnerabilities, even when your software hasn't changed."
                  : <>Explore the open-source software you rely on and add it to <strong className="font-bold">My Software</strong> by selecting &quot;Start Monitoring&quot; to track newly disclosed vulnerabilities across your entire technology stack.</>}
              </p>
            </div>
            {isLoggedIn && (
              <nav aria-label="Software views" className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/?view=mine"
                  aria-current={view === 'mine' ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-semibold border transition-colors ${
                    view === 'mine'
                      ? 'bg-blue-700 border-blue-700 text-white!'
                      : 'bg-brand-card border-brand-border text-brand-text-soft! hover:bg-brand-bg'
                  }`}
                >
                  <LayersIcon sx={{ fontSize: 18 }} aria-hidden="true" />
                  My Software
                </Link>
                <Link
                  href="/?view=discover"
                  aria-current={view === 'discover' ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-semibold border transition-colors ${
                    view === 'discover'
                      ? 'bg-blue-700 border-blue-700 text-white!'
                      : 'bg-brand-card border-brand-border text-brand-text-soft! hover:bg-brand-bg'
                  }`}
                >
                  <ExploreIcon sx={{ fontSize: 18 }} aria-hidden="true" />
                  Discover Software
                </Link>
              </nav>
            )}
          </div>

          {loading || authLoading ? (
            <div className="flex items-center justify-center min-h-[calc(100vh-120px)]">
                <p role="status" className="fixed left-1/2 text-center text-base font-medium text-gray-700 dark:text-brand-text pointer-events-none"
                style={{ top: 'calc(50% + 52px)', transform: 'translateX(-50%)', zIndex: 99999 }}
              >
                {view === 'mine'
                  ? "Pulling together your software's private and public data"
                  : authLoading && requestedView !== 'discover'
                    ? null // sign-in not checked yet, so the screen is not known
                    : 'Give us a minute, we are beaming up Public Organizations'}
              </p>
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 text-red-800 rounded-lg">
              {error}
            </div>
          ) : hasNoSoftware ? (
            <div className="text-center py-12 px-6 bg-brand-card rounded-xl border border-brand-border border-dashed">
              <LayersIcon sx={{ fontSize: 48 }} className="text-gray-300" aria-hidden="true" />
              <h2 className="mt-2 text-xl font-semibold text-gray-900">Build Your Software Collection</h2>
              <p className="mt-2 mx-auto max-w-xl text-sm text-gray-600">
                Add the open-source packages, components and applications you rely on. Ortelius continuously monitors your software for newly disclosed vulnerabilities, even when no new release or deployment has occurred.
              </p>
              <Link
                href="/?view=discover"
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-semibold bg-blue-700 text-white hover:bg-blue-800 transition-colors"
              >
                <ExploreIcon sx={{ fontSize: 18 }} aria-hidden="true" />
                Discover Software
              </Link>
            </div>
          ) : filteredData.length === 0 ? (
            <div className="text-center py-12 bg-brand-card rounded-xl border border-brand-border border-dashed">
              <BusinessIcon className="mx-auto h-12 w-12 text-gray-300" />
              {noViewsSelected ? (
                <>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No views selected</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Choose My Private Orgs, My Software, or Public to see software.
                  </p>
                </>
              ) : (
                <>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No software matches your filters</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Try a different name search or filter. Use Start Monitoring on a card to add software to My Software and keep its vulnerability data fresh.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(360px,1fr))] gap-5 pb-6">
              {filteredData.map((org, idx) => (
                <OrgCard
                  key={idx}
                  org={org}
                  onClick={() => handleOrgClick(org.org_name, org.pending_scan === true || org.import_pending === true)}
                  isMonitoring={favorites.includes(org.org_name)}
                  onToggleMonitoring={handleMonitoringClick}
                  onSettingsClick={user?.orgs?.includes(org.org_name) ? (name) => router.push(`/orgs/${name}`) : undefined}
                />
              ))}
            </div>
          )}
        </div>
      </MainLayoutWrapper>

      {confirmRemoveOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          onClick={() => setConfirmRemoveOrg(null)}
          onKeyDown={(e) => { if (e.key === 'Escape') setConfirmRemoveOrg(null) }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-software-title"
            aria-describedby="remove-software-desc"
            className="w-full max-w-md rounded-xl bg-brand-card dark:bg-brand-card border border-brand-border dark:border-brand-border p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="remove-software-title" className="text-lg font-semibold text-gray-900 dark:text-brand-text">
              Remove from My Software
            </h2>
            <p id="remove-software-desc" className="mt-2 text-sm text-gray-600 dark:text-brand-muted">
              You are requesting to remove this Organization from My Software.
            </p>
            <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-brand-text break-all">{confirmRemoveOrg}</p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmRemoveOrg(null)}
                className="px-4 py-2 rounded-md text-sm font-semibold border border-brand-border text-gray-700! bg-brand-card hover:bg-brand-bg dark:bg-transparent dark:border-brand-border dark:text-brand-text! dark:hover:bg-brand-raised"
              >
                Cancel
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  const orgName = confirmRemoveOrg
                  setConfirmRemoveOrg(null)
                  handleToggleMonitoring(orgName)
                }}
                className="px-4 py-2 rounded-md text-sm font-semibold bg-blue-700 text-white! hover:bg-blue-800"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <Toast
          message={toastMessage}
          onDismiss={() => setToastMessage(null)}
          actionLabel={!isLoggedIn ? 'Sign In' : undefined}
          onAction={!isLoggedIn ? () => router.push('/') : undefined}
        />
      )}
    </div>
  )
}
// useSearchParams requires a Suspense boundary for static rendering.
export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsPageInner />
    </Suspense>
  )
}
