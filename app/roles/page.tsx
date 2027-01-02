'use client'

// User Roles: who can administer, contribute to or view each of the user's
// organizations and products.
import React, { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts'
import OrgMembers from '@/components/OrgMembers'
import ProductMembers from '@/components/ProductMembers'
import { useWaitCursor } from '@/context/WaitCursorContext'
import { useAuth } from '@/context/AuthContext'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import { fetchProducts, type ProductSummary } from '@/lib/products'
import { roleLabel, ROLES } from '@/lib/roles'
import ProductBackLink from '@/components/ProductBackLink'

const CARD = 'rounded-xl border border-brand-border bg-brand-card'

// The members are only requested once the section is opened.
function Section ({ title, note, initiallyOpen, children }: {
  title: string
  note?: string
  initiallyOpen: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(initiallyOpen)
  return (
    <details className={CARD} open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer px-4 py-3 font-semibold text-brand-text">
        <span className="break-words">{title}</span>
        {note && <span className="ml-2 text-sm font-normal text-brand-muted">Your role: {note}</span>}
      </summary>
      {open && <div className="px-4 pb-4">{children}</div>}
    </details>
  )
}

function Roles () {
  useHideSidebarToggle(true)
  const router = useRouter()
  const params = useSearchParams()
  const { user } = useAuth()
  const [products, setProducts] = useState<ProductSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useWaitCursor(!products && !error)

  const load = () => {
    fetchProducts().then(setProducts).catch(e => setError(e instanceof Error ? e.message : 'Request failed'))
  }
  useEffect(load, [])

  const orgs = user?.orgs ?? []
  const wantedOrg = params.get('org')
  const wantedProduct = params.get('product')

  return (
    <main className="flex-1 overflow-y-auto bg-brand-bg w-full">
      <div className="max-w-5xl mx-auto px-6 py-6 space-y-6">
        {wantedProduct ? <ProductBackLink /> : (
          <button type="button" onClick={() => router.back()} className="flex items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
            <ArrowBackIcon sx={{ fontSize: 16 }} />
            Back
          </button>
        )}
        <header>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-brand-text">
            <ManageAccountsIcon sx={{ fontSize: 28 }} className="text-brand-nav dark:text-brand-link" aria-hidden="true" />
            User Roles
          </h1>
          <p className="mt-1 text-sm text-brand-muted">Choose who can manage, contribute to and view your software and products.</p>
        </header>

        <ul className="grid gap-4 md:grid-cols-3">
          {ROLES.map(r => (
            <li key={r.value} className={`${CARD} p-4`}>
              <h2 className="font-semibold text-brand-text">{r.label}</h2>
              <p className="mt-1 text-sm text-brand-muted">{r.description}</p>
            </li>
          ))}
        </ul>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-brand-text">My Software Organizations</h2>
          {orgs.map(org => (
            <Section key={org} title={org} initiallyOpen={wantedOrg === org || (!wantedOrg && !wantedProduct && orgs.length === 1)}>
              <OrgMembers orgName={org} currentUsername={user?.username} />
            </Section>
          ))}
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-brand-text">My Products</h2>
          {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-3 rounded-lg text-sm">{error}</p>}
          {!products && !error && <p role="status" className="text-sm text-brand-muted">Beaming up products…</p>}
          {products?.length === 0 && <p className="text-sm text-brand-muted">You have no products yet.</p>}
          {products?.map(p => (
            <Section key={p.key} title={p.name} note={p.role && roleLabel(p.role)} initiallyOpen={wantedProduct === p.key}>
              <ProductMembers productKey={p.key} role={p.role} onLeave={load} />
            </Section>
          ))}
        </section>
      </div>
    </main>
  )
}

export default function Page () {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Beaming up user roles...</div>}>
      <Roles />
    </Suspense>
  )
}
