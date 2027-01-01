// Merges the CycloneDX SBOMs of the components of a tech stack or collection into
// one CycloneDX document: each package once, with the component(s) that use it.

export interface StackRelease {
  name: string
  version: string
  sbom?: string // the component's CycloneDX JSON
  vulnerabilities: Array<{
    cve_id: string
    severity_rating: string
    severity_score: number
    package: string
    affected_version: string
    fixed_in?: string[]
    full_purl?: string
  }>
}

// Package fields carried over. A copy of another SBOM's entry is not safe, since
// it may use fields this specification version does not have.
const FIELDS = ['type', 'supplier', 'author', 'publisher', 'group', 'name', 'version', 'description', 'scope', 'hashes', 'copyright', 'cpe', 'purl']
const SEVERITIES = ['critical', 'high', 'medium', 'low']

// A package list in this version is licenses, or a single expression. When an
// SBOM mixes them, each expression is kept as a license name.
function licenses (list: any[]): any[] | undefined {
  const named = list.map(l => l.expression
    ? { expression: String(l.expression) }
    : l.license?.id ? { license: { id: l.license.id } } : l.license?.name ? { license: { name: l.license.name } } : null
  ).filter(Boolean) as any[]
  if (named.length === 0) return undefined
  if (named.length === 1) return named
  return named.map(l => l.expression ? { license: { name: l.expression } } : l)
}

// Components may be nested inside one another.
const flatten = (list: any[] = []): any[] => list.flatMap(c => [c, ...flatten(c.components)])

const basePurl = (purl: string) => purl.split(/[?#]/)[0].replace(/@[^@/]*$/, '')

export function mergeSboms (stack: string, releases: StackRelease[], notIncluded: string[], serialNumber: string, timestamp: string, kind = 'Tech Stack') {
  const root = `${kind.toLowerCase().replace(' ', '-')}:${stack}`
  const packages = new Map<string, any>()
  const usedBy = new Map<string, Set<string>>()
  const edges = new Map<string, Set<string>>([[root, new Set()]])
  const affected = new Map<string, any>()
  const edge = (from: string, to: string) => {
    if (!edges.has(from)) edges.set(from, new Set())
    if (from !== to) edges.get(from)!.add(to)
  }

  const components = releases.map(release => {
    const ref = `component:${release.name}@${release.version}`
    edges.get(root)!.add(ref)
    edges.set(ref, new Set())

    const source = release.sbom ? JSON.parse(release.sbom) : {}
    // This SBOM's own references, mapped to the merged ones.
    const merged = new Map<string, string>()
    const mine: any[] = []
    for (const c of flatten(source.components)) {
      if (c.type === 'file' || !c.name) continue
      const key = c.purl || `${c.group ? `${c.group}/` : ''}${c.name}@${c.version ?? ''}`
      if (c['bom-ref']) merged.set(c['bom-ref'], key)
      const entry = packages.get(key) ?? { 'bom-ref': key, type: 'library' }
      for (const field of FIELDS) {
        if (c[field] !== undefined && (field === 'type' || entry[field] === undefined)) entry[field] = c[field]
      }
      entry.licenses ??= licenses(c.licenses ?? [])
      packages.set(key, entry)
      if (!usedBy.has(key)) usedBy.set(key, new Set())
      usedBy.get(key)!.add(`${release.name}@${release.version}`)
      mine.push({ ...c, key })
    }

    // Relationships between packages, as far as the SBOM records them. What no
    // other package depends on hangs directly off the component.
    const dependedOn = new Set<string>()
    const own: string | undefined = source.metadata?.component?.['bom-ref']
    for (const d of source.dependencies ?? []) {
      const from = merged.get(d.ref)
      if (!from || d.ref === own) continue
      for (const to of d.dependsOn ?? []) {
        const target = merged.get(to)
        if (target) { edge(from, target); dependedOn.add(target) }
      }
    }
    for (const p of mine) if (!dependedOn.has(p.key)) edge(ref, p.key)

    for (const v of release.vulnerabilities) {
      const severity = (v.severity_rating ?? '').toLowerCase()
      if (!v.cve_id || v.cve_id === '—' || severity === 'clean') continue
      const match = mine.find(p => String(p.version) === v.affected_version && p.purl && (
        (v.full_purl && basePurl(p.purl) === basePurl(v.full_purl)) || basePurl(p.purl) === basePurl(v.package)
      ))
      const found = affected.get(v.cve_id) ?? {
        id: v.cve_id,
        source: { name: 'OSV', url: `https://osv.dev/vulnerability/${v.cve_id}` },
        ratings: [{
          ...(v.severity_score ? { score: v.severity_score } : {}),
          severity: SEVERITIES.includes(severity) ? severity : 'unknown'
        }],
        refs: new Set<string>(),
        fixed: new Set<string>()
      }
      found.refs.add(match?.key ?? ref)
      for (const fix of v.fixed_in ?? []) found.fixed.add(fix)
      affected.set(v.cve_id, found)
    }

    return { 'bom-ref': ref, type: 'application', name: release.name, version: release.version }
  })

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber,
    version: 1,
    metadata: {
      timestamp,
      tools: { components: [{ type: 'application', name: 'Ortelius' }] },
      component: { 'bom-ref': root, type: 'application', name: stack },
      ...(notIncluded.length ? { properties: notIncluded.map(name => ({ name: 'ortelius:not-included', value: name })) } : {})
    },
    components: [
      ...components,
      ...[...packages.values()].map(p => ({
        ...p,
        properties: [...usedBy.get(p['bom-ref'])!].map(value => ({ name: 'ortelius:used-by', value }))
      }))
    ],
    dependencies: [...edges].map(([ref, dependsOn]) => ({ ref, dependsOn: [...dependsOn] })),
    // Source SBOMs do not record every relationship.
    compositions: [{ aggregate: 'incomplete', dependencies: [root] }],
    vulnerabilities: [...affected.values()].map(({ refs, fixed, ...v }) => ({
      ...v,
      ...(fixed.size ? { recommendation: `Fixed in: ${[...fixed].join(', ')}` } : {}),
      affects: [...refs].map(ref => ({ ref }))
    }))
  }
}
