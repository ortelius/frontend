'use client'

import React, { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import Toast from '@/components/Toast'
import { graphqlQuery, GET_ORG_AGGREGATED_RELEASES } from '@/lib/graphql'
import { GetOrgAggregatedReleasesResponse, OrgAggregatedRelease } from '@/lib/types'
import { useOrg } from '@/context/OrgContext'
import { useAuth } from '@/context/AuthContext'
import MainLayoutWrapper from '@/components/MainLayoutWrapper'
import { fetchFavoriteOrgs, toggleFavoriteOrgOnServer } from '@/lib/favorites'
import { getPendingOrgImports, clearPendingOrgImport } from '@/lib/pendingImports'

// Icons
import BusinessIcon from '@mui/icons-material/Business'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import HubIcon from '@mui/icons-material/Hub'
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import SettingsIcon from '@mui/icons-material/Settings'
import TaskAltIcon from '@mui/icons-material/TaskAlt'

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

// Mid-tone severity colors so the bar reads on both the light and dark themes.
const SEVERITY_SEGMENTS = [
  { key: 'critical_count', label: 'critical', color: '#E24B4A' },
  { key: 'high_count', label: 'high', color: '#D85A30' },
  { key: 'medium_count', label: 'medium', color: '#EF9F27' },
  { key: 'low_count', label: 'low', color: '#378ADD' },
] as const

// ── Org card ─────────────────────────────────────────────────────────────────

function OrgCard({
  org,
  onClick,
  isFavorite,
  onToggleFavorite,
  onSettingsClick,
}: {
  org: OrgAggregatedRelease
  onClick: () => void
  isFavorite: boolean
  onToggleFavorite: (orgName: string) => void
  onSettingsClick?: (orgName: string) => void
}) {
  const isImportPending = org.import_pending === true
  const isPending = org.pending_scan === true || isImportPending
  const endpointPills = org.endpoint_type_counts ?? []
  // Org logo = the GitHub avatar for the org; fall back to initials if it fails to load.
  const [logoFailed, setLogoFailed] = useState(false)
  const logoUrl = org.org_name ? `https://github.com/${encodeURIComponent(org.org_name)}.png?size=80` : null

  const severitySegments = SEVERITY_SEGMENTS
    .map(seg => ({ ...seg, count: org[seg.key] }))
    .filter(seg => seg.count > 0)
  const criticalOrHigh = org.critical_count + org.high_count
  const delta = org.vulnerability_count_delta

  // The whole card is the click target; nested buttons (favorite, settings)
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
      className={`bg-white rounded-xl border shadow-sm p-5 transition flex flex-col ${
        isPending
          ? 'border-blue-200 opacity-75 cursor-default'
          : 'border-gray-200 hover:border-gray-300 hover:shadow-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500'
      }`}
    >
      {/* ── Card header ── */}
      <div className="flex items-start justify-between mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-10 w-10 rounded-lg flex items-center justify-center flex-shrink-0 text-[14px] font-semibold ${
              isPending ? 'bg-blue-50 text-blue-400' : 'bg-blue-50 text-blue-600'
            }`}
            aria-hidden="true"
          >
            {logoUrl && !logoFailed ? (
              <img
                src={logoUrl}
                alt=""
                width={40}
                height={40}
                loading="lazy"
                onError={() => setLogoFailed(true)}
                className="h-10 w-10 rounded-lg object-cover"
              />
            ) : (
              orgInitials(org.org_name)
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="font-semibold text-gray-900 text-base truncate">{org.org_name || 'Library'}</h3>
              {org.org_name && (
                <a
                  href={`https://github.com/${encodeURIComponent(org.org_name)}/.github/blob/HEAD/profile/README.md`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline flex-shrink-0"
                >
                  README
                </a>
              )}
            </div>
            <p className="text-sm text-gray-500">
              {isImportPending
                ? 'Waiting on import…'
                : isPending
                  ? 'Queued for scan'
                  : `${formatCount(org.total_releases)} ${pluralize(org.total_releases, 'release', 'releases')}`}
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
              className="p-1 rounded hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600"
            >
              <SettingsIcon sx={{ fontSize: 18 }} />
            </button>
          )}
          {/* Favorite toggle — requires login; gated in the parent's handler.
              Hidden for import-pending placeholders since the org doesn't
              exist as a real backend record yet to favorite. */}
          {!isImportPending && (
            <button
              onClick={(e) => { e.stopPropagation(); onToggleFavorite(org.org_name) }}
              title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              className="p-1 rounded hover:bg-yellow-50 transition-colors"
            >
              {isFavorite ? (
                <StarIcon sx={{ fontSize: 20 }} className="text-yellow-500" />
              ) : (
                <StarBorderIcon sx={{ fontSize: 20 }} className="text-gray-300 hover:text-yellow-400" />
              )}
            </button>
          )}
        </div>
      </div>

      {isImportPending ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 w-fit">
            <HourglassEmptyIcon sx={{ fontSize: 14 }} className="text-blue-500 animate-pulse" />
            <span className="text-xs font-medium text-blue-700">Waiting on import…</span>
          </div>
          <p className="text-xs text-gray-400">
            Imports run about every 15 minutes. This card will fill in with real data automatically
            once this org has been picked up — no need to refresh.
          </p>
        </div>
      ) : isPending ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 w-fit">
            <HourglassEmptyIcon sx={{ fontSize: 14 }} className="text-blue-500 animate-pulse" />
            <span className="text-xs font-medium text-blue-700">Awaiting first scan</span>
          </div>
          <p className="text-xs text-gray-400">
            The scanner will pick up this repository within the next scan cycle (~10 min).
            Vulnerability data will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="flex flex-col flex-1">
          {/* Vulnerability severity: proportional bar + legend with counts */}
          <div>
            <div className="text-[12px] text-gray-500 mb-2 tabular-nums">
              {formatCount(org.total_vulnerabilities)}{' '}
              {pluralize(org.total_vulnerabilities, 'vulnerability', 'vulnerabilities')}
            </div>
            {org.total_vulnerabilities === 0 ? (
              <div className="flex items-start gap-1.5 min-h-[34px] text-[13px] font-medium text-green-600">
                <TaskAltIcon sx={{ fontSize: 18 }} />
                No known vulnerabilities
              </div>
            ) : severitySegments.length > 0 ? (
              <>
                <div
                  className="flex h-2 gap-0.5 rounded-full overflow-hidden"
                  role="img"
                  aria-label={severitySegments.map(s => `${s.count} ${s.label}`).join(', ')}
                >
                  {severitySegments.map(seg => (
                    <div
                      key={seg.key}
                      style={{ flexGrow: seg.count, flexBasis: 0, minWidth: 6, backgroundColor: seg.color }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[12px] text-gray-600 tabular-nums">
                  {severitySegments.map(seg => (
                    <span key={seg.key} className="inline-flex items-center gap-1">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      {formatCount(seg.count)} {seg.label}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div className="min-h-[34px] text-[12px] text-gray-500">Severity breakdown unavailable</div>
            )}
          </div>

          {/* Endpoint type badges */}
          {endpointPills.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Endpoint Types</p>
              <div className="flex flex-wrap gap-1.5">
                {endpointPills.map((pill) => (
                  <span
                    key={pill.label}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 border border-gray-200 text-gray-600 text-xs font-medium"
                  >
                    {pill.label}
                    <span className="text-gray-400">x{pill.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Stats row — always three columns so cards line up across the grid */}
          <div className="mt-auto pt-5">
          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-gray-100">
            <div title="Synced endpoints">
              <div className="flex items-center gap-2 h-7 text-sm font-medium text-gray-500 mb-1 whitespace-nowrap">
                <HubIcon sx={{ fontSize: 20 }} />
                Endpoints
              </div>
              <p className="text-2xl font-bold text-gray-900 tabular-nums">{formatCount(org.synced_endpoint_count)}</p>
            </div>
            <div>
              <div className="flex items-center gap-2 h-7 text-sm font-medium text-gray-500 mb-1 whitespace-nowrap">
                <Inventory2Icon sx={{ fontSize: 20 }} />
                Dependencies
              </div>
              <p className="text-2xl font-bold text-gray-900 tabular-nums">{formatCount(org.total_dependencies)}</p>
            </div>
            <div title="Average OpenSSF Scorecard score (0–10)">
              <div className="flex items-center gap-2 h-7 text-sm font-medium text-gray-500 mb-1 whitespace-nowrap">
                <img src="/openssf-scorecard.svg" alt="" width={14} height={26} className="h-7 w-auto flex-shrink-0" />
                OpenSSF Scorecard
              </div>
              <p className="text-2xl font-bold text-gray-900 tabular-nums">
                {org.avg_scorecard_score != null ? org.avg_scorecard_score.toFixed(1) : '–'}
              </p>
            </div>
          </div>
          </div>

          {/* Weekly change and urgency. Always rendered so card heights match. */}
          <div className="flex items-center justify-between gap-2 mt-4 min-h-[24px]">
            {delta != null && delta !== 0 ? (
              <span
                className={`text-[12px] font-medium tabular-nums ${delta > 0 ? 'text-red-600' : 'text-green-600'}`}
              >
                {delta > 0 ? '↑' : '↓'} {formatCount(Math.abs(delta))} {delta > 0 ? 'more' : 'fewer'} than last week
              </span>
            ) : delta === 0 ? (
              <span className="text-[12px] text-gray-500">No change since last week</span>
            ) : (
              <span />
            )}
            {criticalOrHigh > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-800 text-[12px] font-medium tabular-nums whitespace-nowrap">
                {formatCount(criticalOrHigh)} critical or high
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ProjectsPage() {
  const router = useRouter()
  const { setSelectedOrg } = useOrg()
  const { user } = useAuth()
  const [data, setData] = useState<OrgAggregatedRelease[]>([])
  // Org names added via Add Project that haven't shown up in `data` yet —
  // rendered as "Waiting on import..." placeholders. See lib/pendingImports.ts.
  const [pendingOrgNames, setPendingOrgNames] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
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

  // Load the user's favorites from the backend once logged in.
  // Logged-out users have no favorites to load — leave the list empty
  // rather than calling an endpoint that requires auth.
  useEffect(() => {
    if (!isLoggedIn) {
      setFavorites([])
      return
    }
    fetchFavoriteOrgs().then(setFavorites)
  }, [isLoggedIn])

  const handleToggleFavorite = async (orgName: string) => {
    if (!isLoggedIn) {
      setToastMessage('Sign in to save favorites')
      return
    }

    // Optimistic update — flip locally first, then confirm with the server.
    const wasFavorited = favorites.includes(orgName)
    setFavorites(prev =>
      wasFavorited ? prev.filter(o => o !== orgName) : [...prev, orgName]
    )

    try {
      const serverFavorites = await toggleFavoriteOrgOnServer(orgName)
      setFavorites(serverFavorites)
    } catch (err) {
      console.error('Failed to update favorite:', err)
      // Roll back the optimistic change on failure
      setFavorites(prev =>
        wasFavorited ? [...prev, orgName] : prev.filter(o => o !== orgName)
      )
      setToastMessage('Could not save favorite — please try again')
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
    router.push('/dashboard')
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

    // Additive (OR) match — an org shows once if it matches ANY checked filter.
    const visibilityMatch =
      (isMyOrg && showMyOrgs) ||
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

  // No views checked at all (My Orgs / Favorites / Public all unchecked) is a
  // distinct empty state from "views are checked, but nothing matched" —
  // the former needs the user to pick a view, the latter needs them to relax
  // a filter or go add a favorite.
  const noViewsSelected = !showMyOrgs && !showFavorites && !showPublic

  return (
    <div className="flex w-full">
      <Sidebar
        filters={filters}
        setFilters={setFilters}
        selectedCategory="orgs"
        isLoggedIn={isLoggedIn}
      />
      <MainLayoutWrapper backgroundClassName="bg-[#dbeafe] dark:bg-[#0f172a]">
        <div className="px-6 py-6 min-h-full">
          <div className="mb-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Organizations</h1>
              <p className="text-gray-600 mt-1">Select an organization to view vulnerability details</p>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center min-h-[calc(100vh-120px)]">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 text-red-800 rounded-lg">
              {error}
            </div>
          ) : filteredData.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200 border-dashed">
              <BusinessIcon className="mx-auto h-12 w-12 text-gray-300" />
              {noViewsSelected ? (
                <>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No views selected</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Choose My Orgs, Favorites, or Public to see organizations.
                  </p>
                </>
              ) : (
                <>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No organizations match your filters</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Try a different name search or enable another view. Add public repos to Favorites from your profile to keep their vulnerability data fresh.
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
                  isFavorite={favorites.includes(org.org_name)}
                  onToggleFavorite={handleToggleFavorite}
                  onSettingsClick={user?.orgs?.includes(org.org_name) ? (name) => router.push(`/orgs/${name}`) : undefined}
                />
              ))}
            </div>
          )}
        </div>
      </MainLayoutWrapper>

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