// The federated SBOM exports for a tech stack or a collection: every component
// in one file.
import { mergeSboms } from './cyclonedx'
import { graphqlQuery } from './graphql'
import type { Collection } from './collections'
import { fetchOrgComponents, type Product, type ProductRelease } from './products'

export interface SbomSubject {
  kind: 'Tech Stack' | 'Collection'
  name: string
  releases: ProductRelease[]
  notIncluded: string[] // what the export leaves out, besides unscanned releases
}

export const techStackSubject = (product: Product): SbomSubject =>
  ({ kind: 'Tech Stack', name: product.name, releases: product.releases, notIncluded: [] })

// A collection covers every project of its organizations, and its individual
// projects. A project listed both ways is included once.
export async function collectionSubject (collection: Collection): Promise<SbomSubject> {
  const releases = new Map<string, ProductRelease>()
  const notIncluded: string[] = []
  for (const org of collection.orgs) {
    const found = await fetchOrgComponents(org)
    if (found.length === 0) notIncluded.push(`${org} (no projects yet)`)
    for (const r of found) releases.set(r.name, r)
  }
  for (const r of collection.projects) if (!releases.has(r.name)) releases.set(r.name, r)
  if (collection.hidden_count > 0) notIncluded.push(`${collection.hidden_count} ${collection.hidden_count === 1 ? 'entry' : 'entries'} you do not have access to`)
  return { kind: 'Collection', name: collection.name, releases: [...releases.values()], notIncluded }
}

interface Vulnerability {
  cve_id: string
  severity_rating: string
  severity_score: number
  package: string
  affected_version: string
  fixed_in?: string[]
  full_purl?: string
}

interface ScannedRelease {
  vulnerabilities?: Vulnerability[]
  sbom?: { content?: string }
}

const QUERY = `
  query SbomExport($name: String!, $version: String!) {
    release(name: $name, version: $version) {
      vulnerabilities { cve_id severity_rating severity_score package affected_version fixed_in full_purl }
      sbom { content }
    }
  }
`

// A package as the component's SBOM describes it.
interface SbomPackage {
  name: string
  version: string
  purl: string
  licenses: string[]
}

function sbomPackages (release: ScannedRelease): SbomPackage[] {
  const content = release.sbom?.content
  if (!content) return []
  const components: any[] = JSON.parse(content).components ?? []
  return components
    .filter(c => c.type !== 'file')
    .map(c => ({
      name: [c.group, c.name].filter(Boolean).join('/'),
      version: String(c.version || 'unknown'),
      purl: String(c.purl || ''),
      // CycloneDX records either a license (by SPDX id or name) or an expression.
      licenses: (c.licenses ?? []).map((l: any) => l.expression || l.license?.id || l.license?.name).filter(Boolean)
    }))
}

// Components fetched at once.
const BATCH = 4

// SBOM packages with no vulnerability, for the "No Risk Packages" section.
function cleanRows (release: ScannedRelease): Vulnerability[] {
  const content = release.sbom?.content
  if (!content) return []
  const components: any[] = JSON.parse(content).components ?? []
  return components
    .filter(c => c.type !== 'file')
    .map(c => {
      let name: string = c.purl || c['bom-ref'] || c.name || ''
      if (name.includes('/') && !name.startsWith('pkg:')) name = name.split('/').pop() || name
      name = name.replace(/@[^@]*$/, '')
      return { name, version: String(c.version || 'unknown'), purl: String(c.purl || name) }
    })
    .filter(pkg => !(release.vulnerabilities ?? []).some(v =>
      v.affected_version === pkg.version && (
        v.full_purl?.split('@')[0] === pkg.purl.split('@')[0] || v.package.split('@')[0] === pkg.name
      )
    ))
    .map(pkg => ({
      cve_id: '—', severity_rating: 'clean', severity_score: 0,
      package: pkg.name, affected_version: pkg.version, fixed_in: [], full_purl: pkg.purl
    }))
}

// Each scanned component's findings and SBOM.
async function fetchScans (subject: SbomSubject) {
  const scanned = subject.releases.filter(r => r.available)
  if (scanned.length === 0) throw new Error('there is nothing scanned to export yet')
  const releases: { name: string, version: string, scan: ScannedRelease }[] = []

  for (let i = 0; i < scanned.length; i += BATCH) {
    releases.push(...await Promise.all(scanned.slice(i, i + BATCH).map(async r => {
      const version = r.resolved_version ?? r.version
      const { release } = await graphqlQuery<{ release: ScannedRelease | null }>(QUERY, { name: r.name, version })
      // A file that silently left a component out would look complete.
      if (!release) throw new Error(`${r.name} ${version} was not found`)
      return { name: r.name, version, scan: release }
    })))
  }
  return { releases, notIncluded: [...subject.releases.filter(r => !r.available).map(r => r.name), ...subject.notIncluded] }
}

function download (subject: SbomSubject, file: Blob, suffix: string) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = `${subject.name.replace(/[^a-z0-9_-]+/gi, '_')}-sbom-${new Date().toISOString().split('T')[0]}${suffix}`
  a.click()
  URL.revokeObjectURL(url)
}

export async function exportSbomPdf (subject: SbomSubject): Promise<void> {
  const { releases, notIncluded } = await fetchScans(subject)
  const res = await fetch('/pdf/generate-sbom-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: subject.kind,
      name: subject.name,
      not_included: notIncluded,
      releases: releases.map(({ name, version, scan }) => ({
        release_name: name,
        release_version: version,
        vulnerabilities: [...(scan.vulnerabilities ?? []), ...cleanRows(scan)],
        packages: sbomPackages(scan)
      }))
    })
  })
  if (!res.ok) throw new Error(await res.text())
  download(subject, await res.blob(), '.pdf')
}

// The same contents as one CycloneDX JSON file, for tools to read.
export async function exportCycloneDx (subject: SbomSubject): Promise<void> {
  const { releases, notIncluded } = await fetchScans(subject)
  const bom = mergeSboms(
    subject.name,
    releases.map(({ name, version, scan }) => ({ name, version, sbom: scan.sbom?.content, vulnerabilities: scan.vulnerabilities ?? [] })),
    notIncluded,
    `urn:uuid:${crypto.randomUUID()}`,
    new Date().toISOString(),
    subject.kind
  )
  download(subject, new Blob([JSON.stringify(bom, null, 2)], { type: 'application/vnd.cyclonedx+json' }), '.cdx.json')
}
