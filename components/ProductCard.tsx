'use client'

// A product's card on My Products, laid out like an organization card.
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import WidgetsIcon from '@mui/icons-material/Widgets'
import CardMenu from '@/components/CardMenu'
import ExposureSummary, { DetailsLink, formatCount, pluralize, type ExposureData } from '@/components/ExposureSummary'
import { releaseExposure } from '@/components/ComponentCard'
import { deleteProduct, fetchProduct, type ProductRelease, type ProductSummary } from '@/lib/products'
import { canAdminister, roleLabel } from '@/lib/roles'

const LINK_LABEL = 'View Technology Stack'

const latest = (dates: Array<string | null | undefined>) => dates.filter(Boolean).sort().pop() ?? null
const oldest = (days: Array<number | null | undefined>) => {
  const known = days.filter((d): d is number => d != null)
  return known.length ? Math.max(...known) : null
}

/** Adds up the components' figures. Endpoints are counted once each. */
function productExposure (releases: ProductRelease[]): ExposureData {
  const parts = releases.filter(r => r.available).map(releaseExposure)
  const deployed = parts.flatMap(p => p.post_deployment ? [p.post_deployment] : [])
  const published = parts.flatMap(p => p.since_publish ? [p.since_publish] : [])
  const sum = <T,>(list: T[], value: (item: T) => number) => list.reduce((total, item) => total + value(item), 0)
  return {
    total_vulnerabilities: sum(parts, p => p.total_vulnerabilities),
    critical_count: sum(parts, p => p.critical_count),
    high_count: sum(parts, p => p.high_count),
    medium_count: sum(parts, p => p.medium_count),
    low_count: sum(parts, p => p.low_count),
    total_dependencies: sum(parts, p => p.total_dependencies),
    synced_endpoint_count: new Set(releases.flatMap(r => r.endpoint_names ?? [])).size,
    since_publish: published.length === 0 ? null : {
      new_total: sum(published, p => p.new_total),
      new_critical: sum(published, p => p.new_critical),
      new_high: sum(published, p => p.new_high),
      new_medium: sum(published, p => p.new_medium),
      new_low: sum(published, p => p.new_low),
      last_published: latest(published.map(p => p.last_published)),
      oldest_unresolved_days: oldest(published.map(p => p.oldest_unresolved_days))
    },
    post_deployment: deployed.length === 0 ? null : {
      new_total: sum(deployed, p => p.new_total),
      new_critical: sum(deployed, p => p.new_critical),
      new_high: sum(deployed, p => p.new_high),
      new_medium: sum(deployed, p => p.new_medium),
      new_low: sum(deployed, p => p.new_low),
      known_exploited: null,
      fixes_available: null,
      impacted_endpoints: new Set(deployed.flatMap(p => p.impacted_endpoint_names ?? [])).size,
      last_deployment: latest(deployed.map(p => p.last_deployment)),
      oldest_unresolved_days: oldest(deployed.map(p => p.oldest_unresolved_days))
    }
  }
}

export default function ProductCard ({ product, onDeleted }: {
  product: ProductSummary
  onDeleted: (key: string) => void
}) {
  const router = useRouter()
  const [releases, setReleases] = useState<ProductRelease[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const key = encodeURIComponent(product.key)
  const href = `/products?id=${key}`
  const count = product.release_count

  useEffect(() => {
    if (count === 0) return
    fetchProduct(product.key)
      .then(p => setReleases(p.releases))
      .catch(err => { console.error('Failed to load product figures:', err); setFailed(true) })
  }, [product.key, count])

  const data = releases && productExposure(releases)

  const remove = async () => {
    if (!window.confirm(`Delete the product "${product.name}"? This removes its tech stack and sharing for everyone and cannot be undone.`)) return
    setDeleting(true)
    try {
      await deleteProduct(product.key)
      onDeleted(product.key)
    } catch (err) {
      setDeleting(false)
      // A popup, because the foot of a tall card can be off screen.
      window.alert(`Could not delete "${product.name}": ${err instanceof Error ? err.message : 'request failed'}`)
    }
  }

  return (
    // The title link is stretched over the card; other controls sit above it.
    <li className="relative flex flex-col rounded-xl border border-brand-border bg-brand-card p-5 shadow-sm hover:shadow-md focus-within:ring-2 focus-within:ring-brand-link">
      <div className="flex items-start justify-between gap-2 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-11 w-11 rounded-lg flex items-center justify-center flex-shrink-0 bg-brand-banner text-brand-link" aria-hidden="true">
            <WidgetsIcon sx={{ fontSize: 24 }} />
          </div>
          <div className="min-w-0">
            <h2 className="font-semibold text-brand-text text-lg break-words">
              <Link href={href} className="after:absolute after:inset-0">{product.name}</Link>
            </h2>
            <p className="text-sm text-brand-muted">
              {formatCount(count)} {pluralize(count, 'component', 'components')}
              {data && ` · ${formatCount(data.synced_endpoint_count)} live ${pluralize(data.synced_endpoint_count, 'endpoint', 'endpoints')}`}
            </p>
          </div>
        </div>
        <div className="relative z-10">
          <CardMenu
            label={`Actions for ${product.name}`}
            items={[
              { label: 'View Tech Stack', onSelect: () => router.push(href) },
              { label: 'User Roles', onSelect: () => router.push(`/roles?product=${key}`) },
              // Administrators only, as the backend requires.
              ...(canAdminister(product.role ?? 'owner') && !deleting ? [{ label: 'Delete Product', onSelect: () => { void remove() } }] : [])
            ]}
          />
        </div>
      </div>

      <p className="pb-3 text-sm text-brand-muted line-clamp-2">
        {product.description || 'No description provided.'}
        {product.role && ` · Your role: ${roleLabel(product.role)}`}
      </p>

      {count === 0
        ? <p className="border-t border-brand-border pt-4 text-sm text-brand-muted">No components yet.</p>
        : data
          ? (
            <ExposureSummary
              data={data}
              linkLabel={LINK_LABEL}
              exposureHref={href}
              openSubtitle="Across all components"
            />
            )
          : (
            <>
              {/* Shown at once; only the figures have to be fetched. */}
              <DetailsLink href={href} label={LINK_LABEL} />
              <p role="status" className="border-t border-brand-border pt-4 text-sm text-brand-muted">{failed ? 'Could not load the vulnerability figures.' : 'Beaming up vulnerabilities…'}</p>
            </>
            )}

      {deleting && <p role="status" className="mt-3 text-sm text-brand-muted">Deleting…</p>}
    </li>
  )
}
