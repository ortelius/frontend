// lib/suggestions.ts
//
// The "Suggested Organizations" report: organizations found in the SBOMs of
// My Software that the user is not monitoring yet (ortelius
// graphql/modules/suggestions).

import { graphqlQuery } from './graphql'
import { fetchFavoriteOrgs, toggleFavoriteOrgOnServer } from './favorites'

export interface SuggestedRepo {
  provider: string
  owner: string
  name: string
}

export interface Suggestion {
  org: string
  repos: SuggestedRepo[]
  package_count: number
  packages: string[]
  release_count: number
  releases: string[]
  vulnerability_count: number
  severities: Record<string, number>
}

export interface SuggestionReport {
  releases_analyzed: number
  releases_without_sbom: number
  packages_total: number
  packages_mapped: number
  available: Suggestion[]
  not_tracked: Suggestion[]
  not_tracked_total: number
}

export async function fetchSuggestions (): Promise<SuggestionReport> {
  const data = await graphqlQuery<{ suggestedOrganizations: SuggestionReport }>(
    'query SuggestedOrganizations { suggestedOrganizations }'
  )
  return data.suggestedOrganizations
}

// toggleFavoriteOrg is a toggle, so only call it when the org isn't already there.
async function ensureMonitored (org: string): Promise<void> {
  const current = await fetchFavoriteOrgs()
  if (!current.includes(org)) await toggleFavoriteOrgOnServer(org)
}

/**
 * Add a suggestion to My Software. An organization Ortelius does not publish yet
 * has its repositories registered for scanning first (POST /tracked-repos).
 */
export async function addSuggestion (suggestion: Suggestion, tracked: boolean): Promise<void> {
  if (tracked) {
    await ensureMonitored(suggestion.org)
    return
  }

  const config = await (await fetch('/config')).json()
  const endpoint: string = config.restEndpoint || 'http://localhost:3000/api/v1'

  let owner: string | null = null
  let failure = 'No repository could be added'
  for (const repo of suggestion.repos) {
    const res = await fetch(`${endpoint}/tracked-repos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(repo)
    })
    const body = await res.json().catch(() => ({}))
    if (res.ok) owner = body.owner || repo.owner
    else failure = body.error || failure
  }
  if (owner === null) throw new Error(failure)
  await ensureMonitored(owner)
}

export function suggestionsToCsv (report: SuggestionReport): string {
  // Values come from SBOMs, so neutralise anything a spreadsheet would run.
  const cell = (value: string | number) => {
    let text = String(value)
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return `"${text.replace(/"/g, '""')}"`
  }
  const header = ['organization', 'in_ortelius', 'critical', 'high', 'vulnerabilities', 'releases', 'packages', 'repositories', 'example_packages']
  const rows = [
    ...report.available.map(s => [s, 'yes'] as const),
    ...report.not_tracked.map(s => [s, 'no'] as const)
  ].map(([s, inOrtelius]) => [
    s.org, inOrtelius, s.severities.CRITICAL ?? 0, s.severities.HIGH ?? 0, s.vulnerability_count,
    s.release_count, s.package_count,
    s.repos.map(r => `${r.provider}/${r.owner}/${r.name}`).join(' '),
    s.packages.join(' ')
  ])
  return [header, ...rows].map(row => row.map(cell).join(',')).join('\n')
}
