'use client'

// The My Products screen: compact rows plus a create dialog.
import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AddIcon from '@mui/icons-material/Add'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import WidgetsIcon from '@mui/icons-material/Widgets'
import { createProduct, fetchProducts, type ProductSummary } from '@/lib/products'

const INPUT = 'mt-1 w-full rounded-md border border-brand-border bg-brand-card px-3 py-2 text-sm font-normal text-brand-text'
const PRIMARY = 'inline-flex items-center gap-1 rounded-md bg-brand-nav px-4 py-2 text-sm font-semibold text-white! hover:opacity-90 disabled:opacity-50 disabled:cursor-default'
const SECONDARY = 'rounded-md border border-brand-border bg-brand-card px-4 py-2 text-sm font-semibold text-brand-text-soft hover:bg-brand-raised disabled:opacity-50'
const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed'

export default function ProductList () {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const [products, setProducts] = useState<ProductSummary[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  useEffect(() => {
    fetchProducts().then(setProducts).catch(e => setLoadError(message(e)))
  }, [])

  const open = () => {
    setName('')
    setDescription('')
    setCreateError(null)
    dialog.current?.showModal()
  }

  const create = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setCreateError(null)
    try {
      const product = await createProduct(name, description)
      setProducts(list => [...(list ?? []), product].sort((a, b) => a.name.localeCompare(b.name)))
      router.push(`/products?id=${encodeURIComponent(product.key)}`)
    } catch (e) {
      setCreateError(message(e))
      setBusy(false)
    }
  }

  const addButton = (
    <button type="button" className={PRIMARY} onClick={open}>
      <AddIcon sx={{ fontSize: 18 }} aria-hidden="true" />
      Add Product
    </button>
  )

  return (
    <section aria-labelledby="my-products-title">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-64">
          <h1 id="my-products-title" className="flex items-center gap-2 text-2xl font-bold text-brand-text">
            <WidgetsIcon sx={{ fontSize: 24 }} className="text-brand-nav dark:text-brand-link" aria-hidden="true" />
            My Products
            {products && <span className="rounded-full border border-brand-border bg-brand-card px-2.5 text-sm font-semibold text-brand-muted">{products.length}</span>}
          </h1>
          <p className="mt-1 text-sm text-brand-muted">Build collections of Organizations to define and monitor a complete product technology stack.</p>
        </div>
        <Link href="/roles" className={PRIMARY}>User Roles</Link>
        {addButton}
      </div>

      {loadError && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{loadError}</p>}
      {!products && !loadError && <p role="status" className="text-sm text-brand-muted">Beaming up products…</p>}

      {products?.length === 0 && (
        <div className="rounded-xl border border-dashed border-brand-border bg-brand-card px-6 py-10 text-center">
          <WidgetsIcon sx={{ fontSize: 40 }} className="text-brand-nav dark:text-brand-link" aria-hidden="true" />
          <h2 className="mt-2 text-lg font-semibold text-brand-text">Create Your First Product</h2>
          <p className="mx-auto mt-1 mb-4 max-w-xl text-sm text-brand-muted">Group the software you depend on into a product tech stack to monitor vulnerabilities in one place.</p>
          {addButton}
        </div>
      )}

      {!!products?.length && (
        <ul className="divide-y divide-brand-border overflow-hidden rounded-xl border border-brand-border bg-brand-card">
          {products.map(p => (
            <li key={p.key}>
              <Link href={`/products?id=${encodeURIComponent(p.key)}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-brand-raised focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-link">
                <WidgetsIcon sx={{ fontSize: 22 }} className="text-brand-nav dark:text-brand-link" aria-hidden="true" />
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block font-semibold text-brand-text break-all">{p.name}</span>
                  {p.description && <span className="block truncate text-sm text-brand-muted">{p.description}</span>}
                </span>
                <span className="text-sm text-brand-muted">{p.release_count} {p.release_count === 1 ? 'component' : 'components'}</span>
                <span className="ml-auto inline-flex items-center text-sm font-semibold text-brand-link">
                  View Tech Stack
                  <ChevronRightIcon sx={{ fontSize: 20 }} aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="create-product-title"
        aria-describedby="create-product-description"
        onCancel={e => { if (busy) e.preventDefault() }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-brand-border bg-brand-card p-6 text-brand-text shadow-xl backdrop:bg-black/50"
      >
        <form onSubmit={create} className="space-y-4">
          <div>
            <h2 id="create-product-title" className="text-lg font-semibold">Create a Product</h2>
            <p id="create-product-description" className="mt-1 text-sm text-brand-muted">Create a collection of software releases that make up your product&apos;s tech stack.</p>
          </div>
          <label className="block text-sm font-semibold">
            Product Name <span className="font-normal text-brand-muted">(required)</span>
            <input className={INPUT} value={name} onChange={e => setName(e.target.value)} required autoFocus />
          </label>
          <label className="block text-sm font-semibold">
            Description <span className="font-normal text-brand-muted">(optional)</span>
            <textarea className={INPUT} value={description} onChange={e => setDescription(e.target.value)} rows={3} />
          </label>
          {createError && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-3 rounded-lg text-sm">{createError}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" className={SECONDARY} onClick={() => dialog.current?.close()} disabled={busy}>Cancel</button>
            <button type="submit" className={PRIMARY} disabled={busy || name.trim() === ''}>Create Product</button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
