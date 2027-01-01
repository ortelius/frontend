'use client'

import React, { useEffect, useState } from 'react'
import Tooltip from '@mui/material/Tooltip'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import GppMaybeIcon from '@mui/icons-material/GppMaybe'
import Link from 'next/link'
import ProductBackLink from '@/components/ProductBackLink'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import ExposureFilterSidebar from '@/components/exposure/ExposureFilterSidebar'
import ExposureCurve from '@/components/exposure/ExposureCurve'
import ExposureSeverityDonut from '@/components/exposure/ExposureSeverityDonut'
import ProjectBreakdown from '@/components/exposure/ProjectBreakdown'
import { useWaitCursor } from '@/context/WaitCursorContext'
import {
  CurveSeries, DEFAULT_FILTERS, SeverityBucket, ExposureFilters, ExposureOptions, Summary,
  fetchExposureOptions, fetchExposureReport, fmtDays, fmtHours, fmtInt, fmtPct
} from '@/lib/exposure'
import { useReportScope } from '@/lib/reportScope'
import { useShowDeployments, useInDiscover } from '@/context/DeploymentsContext'
import { useMember } from '@/lib/useMember'

function MetricCard ({ title, value, note, help, tone, children }: {
  title: string; value: string; note?: string; help: string; tone?: string; children?: React.ReactNode
}) {
  const isNA = value === 'N/A' || value === '–'
  return (
    <div className="bg-white dark:bg-brand-card rounded-xl border border-brand-border shadow-sm p-5 flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium text-brand-text-soft">{title}</h3>
        <Tooltip title={help} arrow placement="top">
          <span tabIndex={0} aria-label={`How ${title} is calculated`} className="inline-flex shrink-0">
            <InfoOutlinedIcon sx={{ fontSize: 17 }} className="text-brand-muted" />
          </span>
        </Tooltip>
      </div>
      <span className={`mt-1 text-3xl font-bold ${isNA ? 'text-brand-muted' : tone ?? 'text-brand-text'}`}>{value}</span>
      {note != null && <p className="mt-2 text-xs text-brand-muted leading-relaxed">{note}</p>}
      {children}
    </div>
  )
}

const BACK = 'flex items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover transition-colors flex-shrink-0'

export default function ExposureIndex () {
  const router = useRouter()
  const { isLoading: authLoading } = useAuth()
  // A card's link preselects ?org= or ?project=. all=1 is for an organization
  // that is not in My Software, so the report has to look at public releases.
  const params = useSearchParams()
  const [filters, setFilters] = useState<ExposureFilters>(() => ({
    ...DEFAULT_FILTERS,
    org: params.get('org') ?? '',
    project: params.get('project') ?? '',
    mine: params.get('all') !== '1'
  }))
  const [options, setOptions] = useState<ExposureOptions>({ orgs: [], projects: [] })
  const [summary, setSummary] = useState<Summary | null>(null)
  const [curve, setCurve] = useState<CurveSeries[]>([])
  const [weekly, setWeekly] = useState<SeverityBucket[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useWaitCursor(loading)
  // The organization screen the report was opened for, if it was.
  const from = useInDiscover() ? '&from=discover' : ''
  const org = params.get('org')
  const orgPage = org ? `/organization?org=${encodeURIComponent(org)}${params.get('all') === '1' ? '&all=1' : ''}${from}` : null
  const scope = useReportScope()
  const { productKey } = scope
  const scopeReady = !productKey || scope.ready
  // Visitors and users with no organization have no My Software, so their report covers
  // public releases. Nothing is requested until the sign-in check has finished.
  const { isMember } = useMember()
  const mine = filters.mine && isMember
  const showDeployments = useShowDeployments()
  const customReady = filters.period !== 'custom' || (filters.start !== '' && filters.end !== '' && filters.start < filters.end)

  // Project drop-down: the product's components, or the projects in My Software.
  useEffect(() => {
    if (authLoading || !scopeReady) return
    if (scope.names) {
      setOptions({ orgs: [], projects: [...scope.names].sort() })
      return
    }
    let cancelled = false
    fetchExposureOptions(mine)
      .then(o => { if (!cancelled) setOptions(o) })
      .catch(e => console.error('Failed to load filter options', e))
    return () => { cancelled = true }
  }, [mine, authLoading, scope, scopeReady])

  // One request per filter change.
  useEffect(() => {
    if (authLoading || !customReady || !scopeReady) return
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchExposureReport({ ...filters, mine }, scope.names)
      .then(r => { if (!cancelled) { setSummary(r.summary); setCurve(r.curve); setWeekly(r.disclosures.weekly) } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load the summary') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [filters, mine, customReady, authLoading, scope, scopeReady])

  const noReleases = summary != null && summary.releases_analyzed === 0

  return (
    <div className="flex w-full">
      <ExposureFilterSidebar filters={filters} setFilters={setFilters} options={options} customReady={customReady} />
      <main className="flex-1 overflow-y-auto relative bg-[#F4F5F7] dark:bg-brand-bg" style={{ width: '100%' }}>
      <div className="max-w-[1400px] mx-auto px-6 py-6 space-y-6">
        <header className="flex items-center gap-4">
          {orgPage
            ? (
              <Link href={orgPage} className={BACK}>
                <ArrowBackIcon sx={{ fontSize: 16 }} />
                Organization Details
              </Link>
              )
            : productKey
              ? <ProductBackLink />
              : (
                <button
                  onClick={() => (window.history.length > 1 ? router.back() : router.push(isMember ? '/?view=mine' : '/?view=discover'))}
                  className={BACK}
                  aria-label="Go back to previous page"
                >
                  <ArrowBackIcon sx={{ fontSize: 16 }} />
                  Back
                </button>
                )}
          <h1 className="text-2xl font-bold text-brand-text flex items-center gap-3">
            <GppMaybeIcon sx={{ fontSize: 32 }} className="text-brand-link-hover" />
            <span>New Open Source CVE Exposure for {filters.project || filters.org || (productKey ? scope.label : isMember ? 'My Software' : 'Public Software')}</span>
          </h1>
        </header>

        {productKey && !scope.ready && <p role="status" className="text-sm text-brand-muted">{scope.message}</p>}

        {error != null && <div role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{error}</div>}
        {summary == null && loading && (
          // The UFO wait cursor is fixed at the center of the screen, so the message sits just below it.
          <div role="status" className="fixed left-1/2 -translate-x-1/2 text-center text-brand-text-soft pointer-events-none" style={{ top: 'calc(50% + 52px)' }}>
            Gathering and counting new CVEs since last {showDeployments ? 'publish/deployment' : 'publish'}.
          </div>
        )}

        {/* 2. Executive summary cards */}
        {summary != null && (
          <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={loading}>
            {noReleases && (
              <p className="mb-4 rounded-lg border border-dashed border-brand-border bg-brand-bg px-4 py-3 text-sm text-brand-text-soft">
                No analyzable releases match these filters. A release needs a publication date and an SBOM to be included.
              </p>
            )}
            <section aria-label={showDeployments ? 'Since the latest release and deployment' : 'Since the latest release'} className={`grid grid-cols-1 ${showDeployments ? 'md:grid-cols-2' : ''} gap-4 mb-4`}>
              <MetricCard title="CVEs Since Last Published Release" value={fmtInt(summary.cves_since_last_release)} tone="text-sev-high-solid"
                note={`Latest release of ${fmtInt(summary.last_release_projects)} projects`}
                help="Unique CVEs disclosed after the publication date of each project's most recent release, that affect that release. Counted up to today, so the reporting period does not apply. The same vulnerability published under several ids (GHSA, PYSEC, CVE) counts once.">
                <ProjectBreakdown label="Projects with new CVEs" projects={summary.last_release_breakdown ?? []} />
              </MetricCard>
              {showDeployments && <MetricCard title="CVEs Since Last Deployment"
                value={summary.cves_since_last_deployment == null ? '–' : fmtInt(summary.cves_since_last_deployment)} tone="text-sev-high-solid"
                note={summary.cves_since_last_deployment == null ? 'No deployments tracked' : `Latest deployment of ${fmtInt(summary.last_deployment_projects)} projects`}
                help="Unique CVEs disclosed after each project's most recent deployment (the last time a release was synced to an endpoint), that affect the deployed release. Counted up to today, so the reporting period does not apply. Shows a dash when none of these projects has a tracked deployment.">
                <ProjectBreakdown label="Deployed projects with new CVEs" projects={summary.last_deployment_breakdown ?? []} />
              </MetricCard>}
            </section>
            <section aria-label="Executive summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <MetricCard title="Projects Monitored" value={fmtInt(summary.projects_monitored)}
                help="Unique open-source projects that have at least one analyzable release (a publication date and an SBOM)." />
              <MetricCard title="Releases Analyzed" value={fmtInt(summary.releases_analyzed)}
                help="Published software versions with a usable publication date and an SBOM, published on or before the end of the reporting period." />
              <MetricCard title="Releases Impacted" value={fmtPct(summary.releases_impacted_pct)} tone="text-sev-high-solid"
                note={`${fmtInt(summary.releases_impacted)} of ${fmtInt(summary.releases_analyzed)} releases`}
                help="Share of analyzed releases affected by at least one CVE that was disclosed after the release was published, within the reporting period." />
              <MetricCard title="Time to First CVE" value={summary.median_days_to_first_cve == null ? 'N/A' : `${fmtDays(summary.median_days_to_first_cve)} days`}
                note="Median among impacted releases published in the period"
                help="Median days from publication to the first newly disclosed CVE, among impacted releases published in the period. Releases not yet impacted are excluded, so this is biased low for young releases." />
              <MetricCard title="New Post-Release CVEs" value={fmtInt(summary.new_post_release_cves)}
                help="Unique CVEs disclosed in the reporting period that affect releases published before the disclosure. The same vulnerability published under several ids (GHSA, PYSEC, CVE) counts once." />
              <MetricCard title="High and Critical CVEs" value={fmtInt(summary.high_critical_cves)} tone="text-sev-critical-solid"
                help="Unique new post-release CVEs rated High or Critical (the highest severity across the ids of the same vulnerability)." />
              <MetricCard title="Vulnerability Disclosure Frequency" value={fmtHours(summary.avg_hours_between_cves)}
                note="Average time between new CVEs"
                help="Length of the reporting period divided by the number of unique new post-release CVEs. N/A when no CVE was disclosed." />
              <MetricCard title="Dependency Exposure" value={fmtPct(summary.dependency_exposure_pct)}
                note={summary.dependency_evidence_count > 0 ? `Based on ${fmtInt(summary.dependency_evidence_count)} CVEs with dependency evidence` : 'No dependency evidence is stored yet'}
                help="Percentage of new post-release CVEs that come from transitive dependencies, among CVEs where direct versus transitive could be determined. N/A when the SBOM match carries no dependency-path evidence." />
            </section>

            <div className="mt-6 grid grid-cols-1 xl:grid-cols-2 gap-6">
              <ExposureCurve curve={curve} />
              <ExposureSeverityDonut weekly={weekly} />
            </div>
          </div>
        )}
      </div>
      </main>
    </div>
  )
}