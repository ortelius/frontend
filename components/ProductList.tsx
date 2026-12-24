'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createProduct, fetchProducts, type ProductSummary } from '@/lib/products'

const CARD = 'rounded-xl border border-brand-border bg-brand-card p-4'
const INPUT = 'rounded-md border border-brand-border bg-brand-card px-3 py-1.5 text-sm text-brand-text'
const BUTTON = 'px-3 py-1.5 rounded-md border border-brand-border bg-brand-card text-sm font-semibold text-brand-text-soft hover:bg-brand-raised disabled:opacity-60 disabled:cursor-default'
const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed'

export default function ProductList () {
  const router = useRouter()
  const [products, setProducts] = useState<ProductSummary[] | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchProducts().then(setProducts).catch(e => setError(message(e)))
  }, [])

  const create = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const product = await createProduct(name, description)
      router.push(`/products?id=${encodeURIComponent(product.key)}`)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-4">
      <form onSubmit={create} className={`${CARD} flex flex-wrap gap-2`}>
        <input className={INPUT} value={name} onChange={e => setName(e.target.value)} placeholder="Product name" aria-label="Product name" required />
        <input className={`${INPUT} flex-1 min-w-48`} value={description} onChange={e => setDescription(e.target.value)} placeholder="Description (optional)" aria-label="Description" />
        <button type="submit" className={BUTTON} disabled={busy || name.trim() === ''}>Create product</button>
      </form>

      {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{error}</p>}
      {!products && !error && <p role="status" className="text-sm text-brand-muted">Loading products…</p>}
      {products?.length === 0 && <p className="text-sm text-brand-muted">You have no products yet.</p>}

      <ul className="space-y-3">
        {products?.map(p => (
          <li key={p.key}>
            <Link href={`/products?id=${encodeURIComponent(p.key)}`} className={`${CARD} block hover:bg-brand-raised`}>
              <span className="font-semibold text-brand-text">{p.name}</span>
              <span className="ml-3 text-sm text-brand-muted">{p.release_count} {p.release_count === 1 ? 'release' : 'releases'}</span>
              {p.description && <span className="block text-sm text-brand-text-soft">{p.description}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
