// The federated SBOM PDF for a tech stack: every component in one report.
import { graphqlQuery } from './graphql'
import type { Product } from './products'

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

export async function exportTechStackSbom (product: Product): Promise<void> {
  const scanned = product.releases.filter(r => r.available)
  const releases: { release_name: string, release_version: string, vulnerabilities: Vulnerability[] }[] = []

  for (let i = 0; i < scanned.length; i += BATCH) {
    releases.push(...await Promise.all(scanned.slice(i, i + BATCH).map(async r => {
      const version = r.resolved_version ?? r.version
      const { release } = await graphqlQuery<{ release: ScannedRelease | null }>(QUERY, { name: r.name, version })
      // A report that silently left a component out would look complete.
      if (!release) throw new Error(`${r.name} ${version} was not found`)
      return {
        release_name: r.name,
        release_version: version,
        vulnerabilities: [...(release.vulnerabilities ?? []), ...cleanRows(release)]
      }
    })))
  }

  const res = await fetch('/pdf/generate-sbom-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tech_stack: product.name,
      not_included: product.releases.filter(r => !r.available).map(r => r.name),
      releases
    })
  })
  if (!res.ok) throw new Error(await res.text())

  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = `${product.name.replace(/[^a-z0-9_-]+/gi, '_')}-sbom-${new Date().toISOString().split('T')[0]}.pdf`
  a.click()
  URL.revokeObjectURL(url)
}
