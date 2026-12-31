// lib/types.ts

// --- Dashboard & MTTR Metrics ---

export interface DetailedSeverityMetrics {
  severity: string

  // A. Remediation Effectiveness
  mttr: number
  mttr_post_deployment: number
  fixed_within_sla_pct: number

  // B. Active Risk Exposure
  mean_open_age: number
  mean_open_age_post_deploy: number
  oldest_open_days: number

  // C. SLA Compliance
  open_beyond_sla_pct: number
  open_beyond_sla_count: number

  // D. Volume & Flow
  new_detected: number
  remediated: number
  backlog_count: number
  open_count: number

  // Release-clocked open exposure (populated even with zero synced endpoints)
  open_count_release: number
  mean_open_age_release: number
  oldest_open_days_release: number
  open_beyond_sla_pct_release: number
  open_beyond_sla_count_release: number
}

export interface ExecutiveSummary {
  total_new_cves: number
  total_fixed_cves: number
  post_deployment_cves: number
  mttr_all: number
  mttr_post_deployment: number
  mean_open_age_all: number
  mean_open_age_post_deploy: number
  open_cves_beyond_sla_pct: number
  oldest_open_critical_days: number
  backlog_delta: number
  fixed_within_sla_pct?: number

  // Release-clocked equivalents (populated even with zero synced endpoints)
  open_cves_release: number
  mean_open_age_release: number
  open_cves_beyond_sla_pct_release: number
  oldest_open_critical_days_release: number
  backlog_delta_release: number
}

export interface EndpointImpactCount {
  type: string
  count: number
}

export interface EndpointImpactMetrics {
  affected_endpoints_count: number
  post_deployment_cves_by_type: EndpointImpactCount[]
}

export interface ReleaseImpactMetrics {
  total_releases_count: number
  deployed_releases_count: number
  undeployed_releases_count: number
}

export interface MTTRAnalysis {
  executive_summary: ExecutiveSummary
  by_severity: DetailedSeverityMetrics[]
  endpoint_impact: EndpointImpactMetrics
  release_impact: ReleaseImpactMetrics
}

export interface GetMTTRAnalysisResponse {
  dashboardMTTR: MTTRAnalysis
}

export interface VulnerabilityTrend {
  date: string
  critical: number
  high: number
  medium: number
  low: number
}

export interface GetVulnerabilityTrendResponse {
  dashboardVulnerabilityTrend: VulnerabilityTrend[]
}

export interface SeverityMetric {
  count: number
  delta: number
}

export interface DashboardGlobalStatus {
  critical: SeverityMetric
  high: SeverityMetric
  medium: SeverityMetric
  low: SeverityMetric
  total_count: number
  total_delta: number
  high_risk_backlog: number
  high_risk_delta: number
}

export interface GetDashboardGlobalStatusResponse {
  dashboardGlobalStatus: DashboardGlobalStatus
}

// --- Application Core Types ---

export interface Vulnerability {
  cve_id: string
  summary?: string
  severity_score?: number
  severity_rating: string
  package: string
  affected_version?: string
  fixed_in?: string[]
  full_purl?: string
  published?: string // CVE/GHSA disclosure date (ISO 8601). Used to flag post-release / post-deployment disclosures.
}

export interface SyncedEndpoint {
  endpoint_name: string
  endpoint_url: string
  endpoint_type: string
  environment: string
  last_sync: string
  status: string
  release_count?: number
  total_vulnerabilities: {
    critical: number
    high: number
    medium: number
    low: number
  }
  releases?: Array<{ release_name: string, release_version: string }>
}

export interface Release {
  key?: string
  name: string
  version: string
  project_type?: string
  content_sha?: string
  dependency_count: number
  vulnerabilities: Vulnerability[]
  openssf_scorecard_score?: number
  synced_endpoint_count?: number
  synced_endpoints?: SyncedEndpoint[]

  // Detailed fields for Build/Source info
  sbom?: { content: string }
  git_commit?: string
  git_branch?: string
  git_tag?: string
  git_repo?: string
  git_org?: string
  git_url?: string
  git_repo_project?: string
  docker_repo?: string
  docker_tag?: string
  docker_sha?: string
  basename?: string
  git_verify_commit?: boolean
  git_signed_off_by?: string
  git_commit_timestamp?: string
  git_commit_authors?: string
  git_committerscnt?: string
  git_total_committerscnt?: string
  git_contrib_percentage?: string
  git_lines_added?: string
  git_lines_deleted?: string
  git_lines_total?: string
  git_prev_comp_commit?: string
  build_date?: string
  build_id?: string
  build_num?: string
  build_url?: string
  scorecard_result?: {
    Score: number
    Scorecard: { Version: string }
    Checks: Array<{ Name: string, Score: number, Reason: string }>
  }
}

export interface GetReleaseResponse {
  release: Release
}

export interface AffectedRelease {
  cve_id: string
  summary?: string
  severity_score?: number
  severity_rating: string
  package: string
  affected_version?: string
  fixed_in?: string[]
  release_name: string
  release_version: string
  project_type?: string
  openssf_scorecard_score?: number
  dependency_count: number
  synced_endpoint_count?: number
  vulnerability_count?: number
  vulnerability_count_delta?: number
  modified: string
  published?: string
  version_count?: number
  is_latest: boolean
}

export interface GetAffectedReleasesResponse {
  affectedReleases: AffectedRelease[]
}

export interface AffectedEndpoint {
  endpoint_name: string
  endpoint_url: string
  endpoint_type: string
  environment: string
  last_sync: string
  status: string
  total_vulnerabilities: {
    critical: number
    high: number
    medium: number
    low: number
  }
}

export interface GetAffectedEndpointsResponse {
  affectedEndpoints: AffectedEndpoint[]
}

export interface GetSyncedEndpointsResponse {
  syncedEndpoints: SyncedEndpoint[]
}

export interface CriticalHighFinding {
  endpoint_name: string
  cve_id: string
  vuln_id: string
  package: string
  severity_rating: string
  severity_score: number
}

export interface GetCriticalHighByEndpointResponse {
  criticalHighByEndpoint: CriticalHighFinding[]
}

export interface Mitigation {
  cve_id: string
  summary: string
  severity_score: number
  severity_rating: string
  package: string
  affected_version?: string
  fixed_in?: string[]
  affected_releases?: number
  affected_endpoints?: number
  full_purl?: string
}

export interface GetVulnerabilitiesResponse {
  vulnerabilities: Mitigation[]
}

export interface ImageData {
  name: string
  version: string
  releaseDate: string
  publisher: string
  description: string
  pulls: string
  updated: string
  verified: boolean
  official: boolean
  tags: string[]
  longDescription?: string
  vulnerabilities: {
    critical: number
    high: number
    medium: number
    low: number
  }
  dependency_count: number
  signed: boolean
  openssfScore: number
  syncedEndpoints: number
  version_count: number
  total_vulnerabilities: number
  vulnerability_count_delta: number
  is_latest: boolean
  /** Critical CVEs on the latest version, highest score first (deduplicated by CVE + package) */
  criticalCves?: CriticalCve[]
}

export interface CriticalCve {
  cve_id: string
  severity_score?: number
  package: string
  affected_version?: string
  fixed_in?: string[]
}

// --- Org Aggregation Types ---

/** Per-type endpoint count for org card badges, e.g. { label: "kubernetes", count: 12 } */
export interface EndpointTypeCount {
  label: string
  count: number
}

export interface OrgAggregatedRelease {
  org_name: string
  total_releases: number
  total_versions: number
  total_vulnerabilities: number
  critical_count: number
  high_count: number
  medium_count: number
  low_count: number
  max_severity_score: number | null
  avg_scorecard_score?: number | null
  total_dependencies: number
  synced_endpoint_count: number
  vulnerability_count_delta?: number | null
  pending_scan?: boolean
  /** Repositories the scanner could not finish, as "owner/name: reason". */
  scan_errors?: string[] | null
  /** Client-only flag: this org hasn't shown up in the backend's aggregated
   *  data at all yet (distinct from `pending_scan`, which means the backend
   *  already has a record but hasn't scanned it). Set locally right after
   *  the Add Project flow, never returned by the API. */
  import_pending?: boolean
  /** Real per-type endpoint breakdown supplied by the backend */
  endpoint_type_counts?: EndpointTypeCount[]
  /** Post-deployment exposure figures for the org card. Supplied by the
   *  backend; the card shows "–" for anything missing. */
  post_deployment?: OrgPostDeployment | null
  /** Open vulnerabilities published after the latest release was built.
   *  Needs no endpoint data, so it works for open-source projects. Null when
   *  no release has a usable build date. */
  since_publish?: OrgSincePublish | null
}

export interface OrgSincePublish {
  new_total: number
  new_critical: number
  new_high: number
  new_medium: number
  new_low: number
  /** ISO timestamp of the most recently published release */
  last_published?: string | null
  /** Age in days of the oldest new vulnerability */
  oldest_unresolved_days?: number | null
}

export interface OrgPostDeployment {
  /** Vulnerabilities first reported after the deployed version was built */
  new_total: number
  new_critical: number
  new_high: number
  new_medium: number
  new_low: number
  /** Of the new ones, how many are on the CISA Known Exploited list */
  known_exploited?: number | null
  /** Endpoints affected by at least one new vulnerability */
  impacted_endpoints?: number | null
  impacted_endpoint_names?: string[]
  /** New vulnerabilities that already have a fixed version */
  fixes_available?: number | null
  /** ISO timestamp of the most recent deployment */
  last_deployment?: string | null
  /** Age in days of the oldest new vulnerability still open */
  oldest_unresolved_days?: number | null
}

export interface GetOrgAggregatedReleasesResponse {
  orgAggregatedReleases: OrgAggregatedRelease[]
}

export interface ReleaseTimelineEntry {
  version: string
  build_date: string | null
  endpoint_count: number
  critical_count: number
  high_count: number
  medium_count: number
  low_count: number
  total_cves: number
  content_sha: string
  is_latest: boolean
}

export interface GetReleaseTimelineResponse {
  releaseTimeline: ReleaseTimelineEntry[]
}