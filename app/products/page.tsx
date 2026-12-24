'use client'

import React, { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import SuggestedReleases from '@/components/SuggestedReleases'
import { useAuth } from '@/context/AuthContext'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import {
  addProductRelease, deleteProduct, fetchProduct,
  removeProductRelease, searchReleases, LATEST,
  type Product, type ProductRelease, type ReleaseCandidate
} from '@/lib/products'

const CARD = 'rounded-xl border border-brand-border bg-brand-card p-4'
const INPUT = 'rounded-md border border-brand-border bg-brand-card px-3 py-1.5 text-sm text-brand-text'
const BUTTON = 'px-3 py-1.5 rounded-md border border-brand-border bg-brand-card text-sm font-semibold text-brand-text-soft hover:bg-brand-raised disabled:opacity-60 disabled:cursor-default'
const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const
const SEVERITY_CLASS = {
  critical: 'bg-sev-critical-bg text-sev-critical-text border-sev-critical-border',
  high: 'bg-sev-high-bg text-sev-high-text border-sev-high-border',
  medium: 'bg-sev-medium-bg text-sev-medium-text border-sev-medium-border',
  low: 'bg-sev-low-bg text-sev-low-text border-sev-low-border'
}

const releaseId = (r: Pick<ProductRelease, 'name' | 'version'>) => `${r.name}@${r.version}`
const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed'

function ProductDetail ({ id }: { id: string }) {
  const router = useRouter()
  const [product, setProduct] = useState<Product | null>(null)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<ReleaseCandidate[] | null>(null)
  // Version picked per release name; unpicked releases follow @latest.
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchProduct(id).then(setProduct).catch(e => setError(message(e)))
  }, [id])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  const find = (event: React.FormEvent) => {
    event.preventDefault()
    void run(async () => {
      setResults(await searchReleases(search))
      setPicked({})
    })
  }

  const remove = () => {
    if (!window.confirm(`Delete the product "${product?.name}"? Its releases are not affected.`)) return
    void run(async () => {
      await deleteProduct(id)
      router.push('/?view=mine')
    })
  }

  // Version each release name currently has in this product.
  const included = new Map(product?.releases.map(r => [r.name, r.version]))
  const orgCount = new Set(product?.releases.map(r => r.org).filter(Boolean)).size

  return (
    <>
      <Link href="/?view=mine" className="flex items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
        <ArrowBackIcon sx={{ fontSize: 16 }} />
        My Software
      </Link>
      {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{error}</p>}
      {!product && !error && <p role="status" className="text-sm text-brand-muted">Loading product…</p>}

      {product && (
        <>
          <header className="flex flex-wrap items-start gap-3">
            <div>
              <h1 className="text-2xl font-bold text-brand-text break-all">{product.name}</h1>
              {product.description && <p className="text-sm text-brand-text-soft">{product.description}</p>}
              <p className="text-sm text-brand-muted">Releases: {product.release_count} · Organizations: {orgCount}</p>
            </div>
            <button type="button" className={`${BUTTON} ml-auto`} onClick={remove} disabled={busy}>Delete product</button>
          </header>

          <ul className="space-y-2">
            {product.releases.map(r => (
              <li key={releaseId(r)} className={`${CARD} flex flex-wrap items-center gap-3`}>
                {r.available
                  ? (
                    <Link href={`/release/${encodeURIComponent(r.name)}?version=${encodeURIComponent(r.resolved_version ?? r.version)}`} className="font-semibold text-brand-link break-all">
                      {r.name} {r.version}
                    </Link>
                    )
                  : <span className="text-brand-muted break-all">{r.name} {r.version} (no longer available)</span>}
                <span className="text-xs text-brand-muted">
                  {r.version !== LATEST ? 'pinned' : r.available ? `currently ${r.resolved_version}` : ''}
                </span>
                {SEVERITIES.filter(s => r[s]).map(s => (
                  <span key={s} className={`px-2 py-0.5 rounded border text-xs font-semibold ${SEVERITY_CLASS[s]}`}>{r[s]} {s}</span>
                ))}
                <button
                  type="button" className={`${BUTTON} ml-auto`} disabled={busy}
                  onClick={() => { void run(async () => setProduct(await removeProductRelease(id, r))) }}
                >
                  Remove
                </button>
              </li>
            ))}
            {product.releases.length === 0 && <li className="text-sm text-brand-muted">No releases yet. Search below to add some.</li>}
          </ul>

          {product.releases.length > 0 && (
            <SuggestedReleases
              productKey={id}
              contents={product.releases.map(r => `${r.name}@${r.resolved_version ?? r.version}`).join()}
              disabled={busy}
              onAdd={release => { void run(async () => setProduct(await addProductRelease(id, release))) }}
            />
          )}

          <section className={`${CARD} space-y-3`}>
            <h2 className="text-lg font-semibold text-brand-text">Add releases</h2>
            <form onSubmit={find} className="flex gap-2">
              <input className={`${INPUT} flex-1`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by org, name or version" aria-label="Search releases" />
              <button type="submit" className={BUTTON} disabled={busy}>Search</button>
            </form>
            {results?.length === 0 && <p className="text-sm text-brand-muted">No matching releases.</p>}
            {results?.length === 50 && <p className="text-sm text-brand-muted">Showing the first 50 matches. Refine the search to see others.</p>}
            <ul className="divide-y divide-brand-border">
              {results?.map(c => {
                const release = { name: c.name, version: picked[c.name] ?? included.get(c.name) ?? LATEST }
                const current = included.get(c.name)
                const added = current === release.version
                return (
                  <li key={c.name} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="text-sm text-brand-text break-all">{c.name}</span>
                    <span className="ml-auto" />
                    <select
                      className={INPUT} value={release.version} aria-label={`Version of ${c.name}`}
                      onChange={e => setPicked(prev => ({ ...prev, [c.name]: e.target.value }))}
                    >
                      <option value={LATEST}>{LATEST}</option>
                      {current && current !== LATEST && !c.versions.includes(current) && <option value={current}>{current}</option>}
                      {c.versions.map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <button
                      type="button" className={`${BUTTON} w-20`} disabled={busy || added}
                      onClick={() => { void run(async () => setProduct(await addProductRelease(id, release))) }}
                    >
                      {added ? 'Added' : current ? 'Change' : 'Add'}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}
    </>
  )
}

function ProductsContent () {
  useHideSidebarToggle(true)
  const id = useSearchParams().get('id')
  const router = useRouter()
  const { user, isLoading } = useAuth()

  useEffect(() => {
    if (!id) router.replace('/?view=mine')
  }, [id, router])

  return (
    <main className="flex-1 overflow-y-auto bg-brand-bg w-full">
      <div className="max-w-4xl mx-auto px-6 py-6 space-y-4">
        {!isLoading && !user && <p className={`${CARD} text-sm text-brand-text-soft`}>Sign in to manage your products.</p>}
        {user && id && <ProductDetail key={id} id={id} />}
      </div>
    </main>
  )
}

export default function Page () {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Loading products...</div>}>
      <ProductsContent />
    </Suspense>
  )
}
