'use client'

import React, { Suspense, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf'
import ComponentTable from '@/components/ComponentTable'
import EndpointMapper from '@/components/EndpointMapper'
import PostDeploymentLink from '@/components/PostDeploymentLink'
import ProductList from '@/components/ProductList'
import { anyDeployed } from '@/components/ReportNav'
import SuggestedReleases from '@/components/SuggestedReleases'
import { useAuth } from '@/context/AuthContext'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import {
  addProductEndpoints, addProductRelease, fetchProductDeployments, removeProductEndpoint, fetchProduct,
  removeProductRelease, searchReleases, updateProduct, LATEST,
  type ComponentDeployment, type Product, type ProductRelease, type ReleaseCandidate
} from '@/lib/products'
import { canContribute, roleLabel } from '@/lib/roles'
import { exportTechStackSbom } from '@/lib/sbomExport'
import { useWaitCursor } from '@/context/WaitCursorContext'

const CARD = 'rounded-xl border border-brand-border bg-brand-card p-4'
const INPUT = 'rounded-md border border-brand-border bg-brand-card px-3 py-1.5 text-sm text-brand-text'
const BUTTON = 'px-3 py-1.5 rounded-md border border-brand-border bg-brand-card text-sm font-semibold text-brand-text-soft hover:bg-brand-raised disabled:opacity-60 disabled:cursor-default'
const HEADER_BUTTON = 'px-4 py-2 rounded-md bg-brand-nav text-sm font-semibold text-white! hover:opacity-90 disabled:opacity-50 disabled:cursor-default'
const EMPTY_HINT = 'Add a component to the tech stack first.'

/** A header menu link, greyed out while the product has no components. */
function HeaderLink ({ href, empty, children }: { href: string, empty: boolean, children: React.ReactNode }) {
  if (!empty) return <Link href={href} className={HEADER_BUTTON}>{children}</Link>
  return (
    <span role="link" aria-disabled="true" title={EMPTY_HINT} className={`${HEADER_BUTTON} opacity-50 cursor-default hover:opacity-50!`}>
      {children}
    </span>
  )
}

const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed'

function ProductDetail ({ id }: { id: string }) {
  const [product, setProduct] = useState<Product | null>(null)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<ReleaseCandidate[] | null>(null)
  // Version picked per release name; unpicked releases follow @latest.
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const suggestions = useRef<HTMLDivElement>(null)
  // Unsaved name and description while editing, otherwise null.
  const [draft, setDraft] = useState<{ name: string, description: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Components checked in the table, and whether their endpoints are being entered.
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [mapping, setMapping] = useState(false)
  const [deployments, setDeployments] = useState<ComponentDeployment[] | null>(null)
  const [exporting, setExporting] = useState(false)
  useWaitCursor((!product && !error) || exporting)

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

  const exportSbom = async () => {
    if (!product) return
    setExporting(true)
    setError(null)
    try {
      await exportTechStackSbom(product)
    } catch (e) {
      setError(`PDF export failed: ${message(e)}`)
    } finally {
      setExporting(false)
    }
  }

  const find = (event: React.FormEvent) => {
    event.preventDefault()
    void run(async () => {
      setResults(await searchReleases(search))
      setPicked({})
    })
  }

  // Focus moves too, so keyboard and screen reader users follow the jump.
  const jumpToSuggestions = () => {
    suggestions.current?.focus({ preventScroll: true })
    suggestions.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const save = (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft) return
    void run(async () => {
      setProduct(await updateProduct(id, draft.name, draft.description))
      setDraft(null)
    })
  }

  // Checked names that are still in the product.
  const chosen = product?.releases.filter(r => r.available && selected.has(r.name)).map(r => r.name) ?? []

  // Loaded when the form opens, and again after something is removed.
  useEffect(() => {
    if (!mapping) return
    setDeployments(null)
    fetchProductDeployments(id).then(setDeployments).catch(e => setError(message(e)))
  }, [id, mapping])

  const removeEndpoint = (d: ComponentDeployment) => {
    if (!window.confirm(`Remove ${d.name} from ${d.endpoint}? The history is kept.`)) return
    void run(async () => {
      setProduct(await removeProductEndpoint(id, d.name, d.endpoint))
      setDeployments(await fetchProductDeployments(id))
    })
  }

  const saveEndpoints = (endpoints: { name: string, endpoint: string }[], replace: boolean) => {
    void run(async () => {
      setProduct(await addProductEndpoints(id, endpoints, replace))
      setSelected(new Set())
      setMapping(false)
    })
  }

  const editable = canContribute(product?.role)
  const empty = product?.releases.length === 0
  // Version each release name currently has in this product.
  const included = new Map(product?.releases.map(r => [r.name, r.version]))
  const orgCount = new Set(product?.releases.map(r => r.org).filter(Boolean)).size

  return (
    <>
      <Link href="/products" className="flex items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
        <ArrowBackIcon sx={{ fontSize: 16 }} />
        My Products
      </Link>
      {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{error}</p>}
      {!product && !error && <p role="status" className="text-sm text-brand-muted">Beaming up product…</p>}

      {product && (
        <>
          <header className="flex flex-wrap items-start gap-3">
            <div className="flex-1 min-w-64">
              {draft
                ? (
                  <form onSubmit={save} onKeyDown={e => { if (e.key === 'Escape') setDraft(null) }} className="flex max-w-3xl flex-col gap-2">
                    <input
                      className={INPUT} value={draft.name} aria-label="Product name" placeholder="Product name" required autoFocus
                      onChange={e => setDraft({ ...draft, name: e.target.value })}
                    />
                    <textarea
                      className={INPUT} value={draft.description} aria-label="Description" placeholder="Description (optional)" rows={3}
                      onChange={e => setDraft({ ...draft, description: e.target.value })}
                    />
                    <div className="flex gap-2">
                      <button type="submit" className={BUTTON} disabled={busy || draft.name.trim() === ''}>Save</button>
                      <button type="button" className={BUTTON} onClick={() => setDraft(null)} disabled={busy}>Cancel</button>
                    </div>
                  </form>
                  )
                : (
                  <>
                    <h1 className="text-2xl font-bold text-brand-text break-words">{product.name}</h1>
                    <p className="text-sm text-brand-text-soft whitespace-pre-line">{product.description || 'No description provided.'}</p>
                  </>
                  )}
              <p className="text-sm text-brand-muted">Components: {product.release_count} · Organizations: {orgCount}{product.role && ` · Your role: ${roleLabel(product.role)}`}</p>
            </div>
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              {editable && <button
                type="button" className={HEADER_BUTTON} disabled={chosen.length === 0}
                title={empty ? EMPTY_HINT : chosen.length === 0 ? 'Check one or more components in the table first.' : undefined}
                onClick={() => setMapping(true)}
              >
                Add/Change Endpoint
              </button>}
              <HeaderLink empty={empty} href={`/releases?product=${encodeURIComponent(id)}`}>
                Published Releases and Deployments
              </HeaderLink>
              <PostDeploymentLink href={`/post-deployment?product=${encodeURIComponent(id)}`} className={HEADER_BUTTON} deployed={anyDeployed(product.releases)} />
              <HeaderLink empty={empty} href={`/cve-metrics?product=${encodeURIComponent(id)}`}>
                CVE Metrics
              </HeaderLink>
              {editable && <button
                type="button" className={HEADER_BUTTON} disabled={empty}
                title={empty ? 'Add a component first. Suggestions come from its SBOM.' : undefined}
                onClick={jumpToSuggestions}
              >
                Suggest components
              </button>}
              <HeaderLink empty={empty} href={`/roles?product=${encodeURIComponent(id)}`}>
                User Roles
              </HeaderLink>
              {editable && !draft && (
                <button type="button" className={HEADER_BUTTON} disabled={empty} title={empty ? EMPTY_HINT : undefined} onClick={() => setDraft({ name: product.name, description: product.description ?? '' })}>
                  Edit
                </button>
              )}
            </div>
          </header>

          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold text-brand-text break-all">{product.name} Tech Stack</h2>
            <button
              type="button" onClick={() => { void exportSbom() }}
              disabled={exporting || !product.releases.some(r => r.available)}
              className="ml-auto flex items-center gap-2 px-4 py-2 rounded-md border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 hover:border-red-400 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              title="Export one SBOM report covering every component in this tech stack"
            >
              <PictureAsPdfIcon sx={{ width: 18, height: 18 }} />
              {exporting ? 'Generating PDF…' : 'Tech Stack Federated SBOM'}
            </button>
          </div>

          {mapping && chosen.length > 0 && (
            <EndpointMapper names={chosen} deployments={deployments} busy={busy} error={error} onSave={saveEndpoints} onRemove={removeEndpoint} onCancel={() => setMapping(false)} />
          )}

          {product.releases.length === 0
            ? <p className="text-sm text-brand-muted">No components yet.{editable && ' Search below to build your tech stack.'}</p>
            : (
              <ComponentTable
                releases={product.releases} reportScope={`product=${encodeURIComponent(id)}`} disabled={busy}
                selected={selected} onSelect={setSelected} readOnly={!editable}
                onRemove={r => { void run(async () => setProduct(await removeProductRelease(id, r))) }}
              />
              )}

          {editable && product.releases.length > 0 && (
            <div id="suggested-releases" ref={suggestions} tabIndex={-1} className="scroll-mt-4 focus:outline-none">
              <SuggestedReleases
                productKey={id}
                contents={product.releases.map(r => `${r.name}@${r.resolved_version ?? r.version}`).join()}
                disabled={busy}
                onAdd={release => { void run(async () => setProduct(await addProductRelease(id, release))) }}
                onTrack={async name => setProduct(await addProductRelease(id, { name, version: LATEST }))}
              />
            </div>
          )}

          {editable && <section className={`${CARD} space-y-3`}>
            <div>
              <h2 className="text-lg font-semibold text-brand-text">Add components</h2>
              <p className="text-sm text-brand-muted">
                Search for the public and private components your product uses and add them to its tech stack. Choose a specific version, or @latest to follow the newest version automatically.
              </p>
            </div>
            <form onSubmit={find} className="flex gap-2">
              <input className={`${INPUT} flex-1`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by org, name or version" aria-label="Search components" />
              <button type="submit" className={BUTTON} disabled={busy}>Search</button>
            </form>
            {results?.length === 0 && <p className="text-sm text-brand-muted">No matching components.</p>}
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
          </section>}
        </>
      )}
    </>
  )
}

function ProductsContent () {
  useHideSidebarToggle(true)
  const id = useSearchParams().get('id')
  const { user, isLoading } = useAuth()

  return (
    <main className="flex-1 overflow-y-auto bg-brand-bg w-full">
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-4">
        {!isLoading && !user && <p className={`${CARD} text-sm text-brand-text-soft`}>Sign in to manage your products.</p>}
        {user && (id ? <ProductDetail key={id} id={id} /> : <ProductList />)}
      </div>
    </main>
  )
}

export default function Page () {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Beaming up products...</div>}>
      <ProductsContent />
    </Suspense>
  )
}
