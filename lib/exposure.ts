// Types, query and formatting helpers for the New Open Source CVE Exposure.
// The numbers are computed by the backend (graphql/modules/exposure); this file only
// describes and formats them. Nothing here invents a statistic.

import { graphqlQuery } from '@/lib/graphql'

export type Num = number | null

/** Executive summary cards. A null value means "not available" and is shown as N/A. */
export interface Summary {
  projects_monitored: number
  releases_analyzed: number
  releases_impacted: number
  releases_impacted_pct: Num
  median_days_to_first_cve: Num
  new_post_release_cves: number
  high_critical_cves: number
  avg_hours_between_cves: Num
  dependency_exposure_pct: Num
  dependency_evidence_count: number
  // Counted from each project's latest release / latest deployment up to now.
  cves_since_last_release: number
  last_release_projects: number
  cves_since_last_deployment: number | null // null: no deployment data
  last_deployment_projects: number
  // Projects behind those two counts. Absent when the backend predates them.
  last_release_breakdown?: ProjectCount[] | null
  last_deployment_breakdown?: ProjectCount[] | null
}

/** One project's share of a "CVEs since ..." card. */
export interface ProjectCount {
  org: string
  project: string
  version: string
  endpoint?: string // where it was last deployed; deployment list only
  count: number
}

/** One point of the exposure curve (Kaplan-Meier cumulative incidence). */
export interface CurvePoint {
  days: number
  pct: Num // null: not enough releases observed at this age
  eligible_pct: Num
  at_risk: number
  impacted: number
}

export interface CurveSeries {
  severity: string // ALL, CRITICAL, HIGH, MEDIUM, LOW, UNKNOWN, HIGH_CRITICAL
  points: CurvePoint[]
}

/** New CVEs disclosed in one week, by severity. */
export interface SeverityBucket {
  start: string
  critical: number
  high: number
  medium: number
  low: number
  unknown: number
}

/** The parts of the report the screen shows. */
export interface ExposureReport {
  summary: Summary
  curve: CurveSeries[]
  disclosures: { weekly: SeverityBucket[] }
}

export interface ExposureOptions {
  orgs: string[]
  projects: string[]
}

export type PeriodKey = '24h' | '7d' | '14d' | '30d' | '90d' | '6m' | '12m' | 'custom'

export interface ExposureFilters {
  period: PeriodKey
  start: string
  end: string
  project: string
  org: string
  ecosystem: string
  severities: string[]
  mine: boolean
  dependency: 'all' | 'direct' | 'transitive'
}

// Default: My Software over the last 24 hours. The report is limited to My Software.
export const DEFAULT_FILTERS: ExposureFilters = {
  period: '24h',
  start: '',
  end: '',
  project: '',
  org: '',
  ecosystem: '',
  severities: [],
  mine: true, // the report covers My Software only
  dependency: 'all'
}

export const PERIOD_LABELS: Record<PeriodKey, string> = {
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '14d': 'Last 14 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  '6m': 'Last 6 months',
  '12m': 'Last 12 months',
  custom: 'Custom range'
}

export const ECOSYSTEMS = ['npm', 'pypi', 'maven', 'golang', 'cargo', 'nuget', 'gem', 'composer', 'deb', 'apk', 'docker', 'github']

const REPORT_QUERY = `
  query PostReleaseExposure(
    $period: String, $start: String, $end: String, $project: String, $org: String,
    $ecosystem: String, $severities: [String], $mine: Boolean, $dependency: String, $names: [String!]
  ) {
    postReleaseExposure(
      period: $period, start: $start, end: $end, project: $project, org: $org,
      ecosystem: $ecosystem, severities: $severities, mine: $mine, dependency: $dependency, names: $names
    )
  }
`

const OPTIONS_QUERY = `
  query PostReleaseExposureOptions($mine: Boolean) {
    postReleaseExposureOptions(mine: $mine)
  }
`

// names limits the report to one product's components.
export async function fetchExposureReport (f: ExposureFilters, names?: string[]): Promise<ExposureReport> {
  const data = await graphqlQuery<{ postReleaseExposure: Partial<ExposureReport> }>(REPORT_QUERY, {
    period: f.period,
    start: f.start,
    end: f.end,
    project: f.project,
    org: f.org,
    ecosystem: f.ecosystem,
    severities: f.severities,
    mine: f.mine,
    dependency: f.dependency,
    names
  })
  const r = data.postReleaseExposure
  return { summary: r.summary as Summary, curve: r.curve ?? [], disclosures: { weekly: r.disclosures?.weekly ?? [] } }
}

export async function fetchExposureOptions (mine: boolean): Promise<ExposureOptions> {
  const data = await graphqlQuery<{ postReleaseExposureOptions: Partial<ExposureOptions> | null }>(OPTIONS_QUERY, { mine })
  return {
    orgs: data.postReleaseExposureOptions?.orgs ?? [],
    projects: data.postReleaseExposureOptions?.projects ?? []
  }
}

// ── Formatting ───────────────────────────────────────────────────────────────

export const NA = 'N/A'

export function fmtInt (n: number | null | undefined): string {
  return n == null ? NA : n.toLocaleString('en-US')
}

export function fmtPct (n: Num | undefined): string {
  return n == null ? NA : `${n}%`
}

export function fmtDays (n: Num | undefined): string {
  return n == null ? NA : `${n}`
}

export function fmtHours (h: Num | undefined): string {
  if (h == null) return NA
  if (h >= 48) return `${Math.round(h / 24 * 10) / 10} days`
  return `${h} hrs`
}