'use client'

// The trail pinned to the bottom of the screen. It follows the same structure as
// the back links: a section, then the screens that lead to this one.
import React from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { useInDiscover, useShowDeployments } from '@/context/DeploymentsContext'
import { useOrg } from '@/context/OrgContext'
import { useMember } from '@/lib/useMember'

interface Crumb { label: string, href?: string }

// Names in the URL may or may not still be encoded.
const decode = (s: string) => {
  try { return decodeURIComponent(s) } catch { return s }
}

function useCrumbs (): Crumb[] {
  const pathname = usePathname()
  const params = useSearchParams()
  const inDiscover = useInDiscover()
  const showDeployments = useShowDeployments()
  const { isMember } = useMember()
  const { selectedOrg } = useOrg()
  const [section, name] = pathname.split('/').filter(Boolean)
  const releases = showDeployments ? 'Published Releases and Deployments' : 'Published Releases'
  const reports: Record<string, string> = {
    releases,
    'post-deployment': 'Post-Deployment CVE Exposure',
    'cve-metrics': 'CVE Metrics',
    'vulnerability-exposure-index': 'New CVE Exposure',
    roles: 'User Roles'
  }

  if (section === 'invitation') return []

  // Screens within a product, carried along as ?product=<key>.
  const product = params.get('product')
  if (section === 'products' || product) {
    const key = section === 'products' ? params.get('id') : product
    const trail: Crumb[] = [{ label: 'My Products', href: '/products' }]
    if (key) trail.push({ label: 'Tech Stack', href: `/products?id=${encodeURIComponent(key)}` })
    if (section !== 'products') trail.push({ label: reports[section] ?? decode(name ?? section) })
    return trail
  }

  const discover = inDiscover || params.get('view') === 'discover' || !isMember
  const home: Crumb = discover
    ? { label: 'Discover Software', href: '/?view=discover' }
    : { label: 'My Software', href: '/?view=mine' }
  const organization = (org: string): Crumb => ({
    label: org,
    href: `/organization?org=${encodeURIComponent(org)}${params.get('all') === '1' ? '&all=1' : ''}${inDiscover ? '&from=discover' : ''}`
  })

  if (!section) return [home]
  if (section === 'collections') {
    const trail = [home, { label: 'Collections', href: '/collections' }]
    return params.get('id') ? [...trail, { label: 'Collection' }] : trail
  }
  if (section === 'suggested-organizations') return [home, { label: 'Suggested Organizations' }]
  if (section === 'top-packages') return [{ label: 'Discover Software', href: '/?view=discover' }, { label: 'Top 10 Vulnerable Packages' }]
  if (section === 'organization') {
    const org = params.get('org') ?? selectedOrg
    return org ? [home, organization(org)] : [home]
  }
  if (section in reports) {
    // The exposure report and roles name their organization in the URL; the
    // other reports are for the selected one.
    const fromUrl = params.get('org')
    const org = section === 'vulnerability-exposure-index' || section === 'roles' ? fromUrl : selectedOrg
    return [home, ...(org ? [organization(org)] : []), { label: reports[section] }]
  }
  if (section === 'release' || section === 'endpoint') return [home, { label: decode(name ?? section) }]
  if (section === 'vulnerability') return [{ label: 'Vulnerabilities', href: '/vulnerabilities' }, { label: decode(name ?? '') }]

  const label = section.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
  return [home, { label }]
}

export default function Breadcrumbs () {
  const crumbs = useCrumbs()
  if (crumbs.length === 0) return null
  return (
    <nav
      aria-label="Breadcrumb"
      className="order-last flex-shrink-0 z-50 flex items-center gap-2 h-9 px-4 overflow-x-auto border-t border-white/10"
      style={{ backgroundColor: 'var(--color-brand-nav)' }}
    >
      {crumbs.map((crumb, i) => {
        const last = i === crumbs.length - 1
        return (
          <React.Fragment key={i}>
            {i > 0 && <ChevronRightIcon sx={{ fontSize: 16 }} className="text-slate-500 flex-shrink-0" />}
            {crumb.href && !last
              ? <Link href={crumb.href} className="text-sm font-semibold whitespace-nowrap text-sky-300! hover:underline">{crumb.label}</Link>
              : <span aria-current={last ? 'page' : undefined} className="text-sm font-semibold whitespace-nowrap text-white! cursor-default">{crumb.label}</span>}
          </React.Fragment>
        )
      })}
    </nav>
  )
}
