'use client'

// The answer to "where is log4j?" The question is asked in the side bar and
// arrives as ?q=. My Products searches deployed endpoints; My Software and a
// collection search published releases.
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useWaitCursor } from '@/context/WaitCursorContext'
import { useShowDeployments } from '@/context/DeploymentsContext'
import { pluralize, formatCount } from '@/components/ExposureSummary'
import { parsePackageQuestion, searchPackages, searchPublishedPackages, type PackageUse } from '@/lib/packageSearch'

const TH = 'px-4 py-2 text-left text-xs font-bold uppercase tracking-wider text-brand-muted'
const TD = 'px-4 py-2 text-sm text-brand-text align-top break-words'
const LINK = 'text-brand-link hover:underline'

export default function PackageSearch ({ scope = 'products', collection, clearHref = '/products' }: {
  scope?: 'products' | 'published'
  collection?: string // key of the collection, when searching one
  clearHref?: string
}) {
  const router = useRouter()
  const asked = useSearchParams().get('q') ?? ''
  const [found, setFound] = useState<{ term: string, uses: PackageUse[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const deployments = useShowDeployments()
  const inProducts = scope === 'products'
  const showDeployments = inProducts && deployments
  useWaitCursor(busy)

  useEffect(() => {
    let cancelled = false
    setFound(null)
    setError(null)
    setBusy(!!asked)
    if (!asked) return
    const { name, version } = parsePackageQuestion(asked)
    ;(inProducts ? searchPackages(name, version) : searchPublishedPackages(name, version, collection))
      .then(uses => { if (!cancelled) setFound({ term: [name, version].filter(Boolean).join(' '), uses }) })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Search failed') })
      .finally(() => { if (!cancelled) setBusy(false) })
    return () => { cancelled = true }
  }, [asked, inProducts, collection])

  if (!asked) return null

  const uses = found?.uses ?? []
  const endpoints = new Set(uses.flatMap(u => u.endpoints)).size
  const components = new Set(uses.map(u => u.component)).size

  return (
    <section className="space-y-3 rounded-xl border border-brand-border bg-brand-card p-4">
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-lg font-semibold text-brand-text break-words">Package search: {asked}</h2>
        <button type="button" className="rounded-md border border-brand-border px-3 py-1.5 text-sm font-semibold text-brand-text-soft hover:bg-brand-raised" onClick={() => router.push(clearHref)}>Clear</button>
      </div>
      {busy && <p role="status" className="text-sm text-brand-muted">Searching…</p>}
      {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-3 rounded-lg text-sm">{error}</p>}

      {found && (
        <>
          <p role="status" className="text-sm text-brand-text">
            {uses.length === 0
              ? `No package matching “${found.term}” was found.`
              : `“${found.term}” is in ${formatCount(components)} ${pluralize(components, 'component', 'components')}${showDeployments ? `, running on ${formatCount(endpoints)} ${pluralize(endpoints, 'endpoint', 'endpoints')}` : ''}.`}
            {uses.length === 500 && ' Only the first 500 uses are shown. Search for a longer name or add a version.'}
          </p>
          {uses.length > 0 && (
            <div className="max-h-[32rem] overflow-auto rounded-lg border border-brand-border">
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-brand-border">
                    <th scope="col" className={TH}>Package</th>
                    <th scope="col" className={TH}>Package version</th>
                    <th scope="col" className={TH}>Component release</th>
                    {inProducts && <th scope="col" className={TH}>Products</th>}
                    {showDeployments && <th scope="col" className={TH}>Running on</th>}
                  </tr>
                </thead>
                <tbody>
                  {uses.map(u => (
                    <tr key={`${u.package}@${u.package_version} ${u.component}@${u.version}`} className="border-b border-brand-border">
                      <td className={`${TD} font-medium`}>{u.package.replace(/^pkg:[^/]+\//, '').replace(/%40/g, '@')}</td>
                      <td className={TD}>{u.package_version || '—'}</td>
                      <td className={TD}>
                        <Link href={`/release/${encodeURIComponent(u.component)}?version=${encodeURIComponent(u.version)}${u.products[0] ? `&product=${encodeURIComponent(u.products[0].key)}` : ''}`} className={LINK}>
                          {u.component} {u.version}
                        </Link>
                      </td>
                      {inProducts && (
                        <td className={TD}>
                          {u.products.map((p, i) => (
                            <React.Fragment key={p.key}>{i > 0 && ', '}<Link href={`/products?id=${encodeURIComponent(p.key)}`} className={LINK}>{p.name}</Link></React.Fragment>
                          ))}
                        </td>
                      )}
                      {showDeployments && (
                        <td className={TD}>
                          {u.endpoints.length === 0
                            ? <span className="text-brand-muted">Published, not deployed</span>
                            : u.endpoints.map((e, i) => (
                              <React.Fragment key={e}>{i > 0 && ', '}<Link href={`/endpoint/${encodeURIComponent(e)}?product=${encodeURIComponent(u.products[0].key)}`} className={LINK}>{e}</Link></React.Fragment>
                            ))}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
