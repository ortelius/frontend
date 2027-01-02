'use client'

import React, { Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTheme } from '@/context/ThemeContext'
import { useSidebar } from '@/context/SidebarContext'
import { useOrg } from '@/context/OrgContext'
import { useAuth } from '@/context/AuthContext'
import { useMember } from '@/lib/useMember'
import { useExport } from '@/context/ExportContext'
import UserMenu from '@/components/UserMenu'
import HelpLink from '@/components/HelpLink'
import Breadcrumbs from '@/components/Breadcrumbs'

// Material UI Icons
import BuildIcon from '@mui/icons-material/Build'
import LightModeIcon from '@mui/icons-material/LightMode'
import DarkModeIcon from '@mui/icons-material/DarkMode'
import MenuIcon from '@mui/icons-material/Menu'
import DownloadIcon from '@mui/icons-material/Download'
import LayersIcon from '@mui/icons-material/Layers'
import ExploreIcon from '@mui/icons-material/Explore'
import WidgetsIcon from '@mui/icons-material/Widgets'
import { ThreatIntelligence } from '@/components/icons'

// Tab icons give way to the labels on smaller screens.
const TAB_ICON = { fontSize: 20, '@media (max-width: 1365px)': { display: 'none' } }

// Hides the organization menu on product screens, their reports, and the
// organization page, which has its own buttons.
function HideOnProduct ({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const onProduct = pathname === '/products' || pathname === '/organization' || searchParams.has('product')
  return onProduct ? null : <>{children}</>
}

// My Software and My Products (signed-in users) and the Discover Software catalog.
function SoftwareNavLinks () {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { isMember } = useMember()
  // A screen with a back button to My Software or My Products belongs to it.
  // Reports scoped to a product count as My Products.
  const underProducts = pathname === '/products' || searchParams.has('product')
  const underMine = ['/organization', '/collections', '/suggested-organizations', '/releases', '/post-deployment', '/cve-metrics', '/vulnerability-exposure-index'].includes(pathname) ||
    pathname.startsWith('/release/') || pathname.startsWith('/endpoint/')
  // Without an organization there is only the catalog, whatever the URL says.
  const view = underProducts ? 'products'
    : underMine ? (isMember ? 'mine' : 'discover')
      : pathname === '/top-packages' ? 'discover'
      : pathname !== '/' ? null : !isMember || searchParams.get('view') === 'discover' ? 'discover' : 'mine'
  const links = [
    ...(isMember ? [
      { id: 'mine', label: 'My Software', href: '/?view=mine', icon: LayersIcon },
      { id: 'products', label: 'My Products', href: '/products', icon: WidgetsIcon },
    ] : []),
    { id: 'discover', label: 'Discover Software', href: '/?view=discover', icon: ExploreIcon },
  ]
  return (
    <>
      {links.map(({ id, label, href, icon: Icon }) => (
        <Link
          key={id}
          href={href}
          aria-current={view === id ? 'page' : undefined}
          className={`
            group flex items-center gap-1.5 px-2 h-full text-sm font-medium border-b-2 transition-colors leading-tight
            ${view === id
              ? 'border-brand-accent text-sky-300!'
              : 'border-transparent text-slate-100! hover:text-white! hover:border-slate-500'
            }
          `}
        >
          <Icon sx={TAB_ICON} />
          <span className="font-semibold">{label}</span>
        </Link>
      ))}
    </>
  )
}

export default function TopNavigation() {
  const pathname = usePathname()
  const router = useRouter()
  const { isDark, toggleTheme } = useTheme()
  const { toggleSidebar, sidebarToggleHidden } = useSidebar()
  const { selectedOrg } = useOrg()
  const { toggleExportMode } = useExport()
  const { user, isLoading } = useAuth() // Added auth hook

  // Invitation/account-activation flow — suppress breadcrumbs and the
  // public-data banner on this route; the token in the URL isn't useful
  // to show, and the sign-in/sign-up prompt doesn't apply to someone who's
  // mid-way through activating their own account.
  const isInvitationPage = pathname.startsWith('/invitation')

  // Pages with nothing to export: onboarding, invitation and auth screens
  const showSaveSvg =
    !isInvitationPage && !pathname.startsWith('/welcome') && !pathname.startsWith('/auth')

  // Detail pages highlight the tab of the list page they belong to
  const DETAIL_ROUTE_PREFIX: Record<string, string[]> = {
    '/vulnerabilities': ['/vulnerability/'],
  }

  const isActive = (path: string) => {
    if (pathname === path) return true
    const detailPrefix = DETAIL_ROUTE_PREFIX[path]
    return detailPrefix !== undefined && detailPrefix.some(prefix => pathname.startsWith(prefix))
  }

  // Always show all nav items, but disable them when no org is selected
  const contextNavItems = [
    { label: 'Mitigations', icon: BuildIcon, path: '/mitigations', hidden: true },
    { label: 'Vulnerabilities', icon: ThreatIntelligence, path: '/vulnerabilities', hidden: true },
  ]

  // Only show banner if not loading, no user logged in, and not on the
  // invitation/account-activation flow
  const showBanner = !isLoading && !user && !isInvitationPage;

  // Shared style for the neutral pill buttons (sidebar toggle, Switch Org)
  const pillButtonClass = `rounded-md transition-colors focus:outline-none text-slate-200! bg-white/10 hover:bg-white/20 hover:text-white!`

  return (
    <>
    <div className="flex flex-col flex-shrink-0 z-50 shadow-sm relative">
      <nav
        className="flex-shrink-0"
        style={{
          backgroundColor: 'var(--color-brand-nav)',
          borderBottom: '3px solid var(--color-brand-accent)',
        }}
      >
        {/* Single header row: brand | tabs | actions */}
        <div className="flex items-center h-16 px-4 pb-1.5 gap-4">
          {!sidebarToggleHidden && (
            <button
              onClick={toggleSidebar}
              className={`p-1.5 flex-shrink-0 ${pillButtonClass}`}
              title="Toggle Sidebar"
              aria-label="Toggle Sidebar"
            >
              <MenuIcon sx={{ fontSize: 20 }} />
            </button>
          )}

          {/* Brand: logo + product name + hosting attribution */}
          <Link
            href="/"
            className="flex items-center gap-3 flex-shrink-0"
            aria-label="Ortelius organizations"
          >
            <img
              src="/ortelius-logo.svg"
              alt=""
              className="h-11 w-auto object-contain"
            />
            <span className="hidden sm:flex flex-col leading-tight">
              <span className="text-base font-bold tracking-tight text-white">
                Ortelius
              </span>
              <span className="text-xs text-slate-300!">
                Hosted by{' '}
                <span className="font-semibold text-slate-200">Deployhub</span>
              </span>
            </span>
          </Link>

          <div
            className="hidden md:block h-8 w-px flex-shrink-0 bg-white/20"
            aria-hidden="true"
          />

          {/* Primary navigation tabs */}
          <div className="flex items-center gap-1 h-full flex-1 min-w-0 overflow-x-auto">
            <Suspense fallback={null}>
              <SoftwareNavLinks />
            </Suspense>
            <Suspense fallback={null}>
            <HideOnProduct>
            {contextNavItems.map((item) => {
              const Icon = item.icon
              const active = isActive(item.path)
              const isHidden = item.hidden === true

              // Hide the tabs entirely until an organization has been selected
              if (isHidden || !selectedOrg) {
                return null
              }

              return (
                <Link
                  key={item.path}
                  href={item.path}
                  aria-current={active ? 'page' : undefined}
                  className={`
                    group flex items-center gap-1.5 px-2 h-full text-sm font-medium border-b-2 transition-colors leading-tight
                    ${active
                      ? 'border-brand-accent text-sky-300!'
                      : 'border-transparent text-slate-100! hover:text-white! hover:border-slate-500'
                    }
                  `}
                >
                  <Icon sx={TAB_ICON} />
                  <span className="font-semibold">{item.label}</span>
                </Link>
              )
            })}
            </HideOnProduct>
            </Suspense>

          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {showSaveSvg && (
              <button
                onClick={toggleExportMode}
                className="flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors focus:outline-none text-slate-200! bg-white/10 hover:bg-white/20 hover:text-white!"
                title="Capture Object"
                aria-label="Capture Object"
              >
                <DownloadIcon sx={{ fontSize: 18 }} />
                <span className="hidden sm:inline">Capture Object</span>
              </button>
            )}
            <button
              onClick={toggleTheme}
              className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-link"
              title={isDark ? "Light Mode" : "Dark Mode"}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {/* Same circle as the account button in UserMenu */}
              <div className="w-9 h-9 rounded-full bg-brand-solid hover:bg-blue-700 ring-2 ring-white dark:ring-brand-text shadow-md flex items-center justify-center text-white transition-colors">
                {isDark ? <LightModeIcon sx={{ fontSize: 22 }} /> : <DarkModeIcon sx={{ fontSize: 22 }} />}
              </div>
            </button>
            <UserMenu />
            <HelpLink />
          </div>
        </div>
      </nav>

      {/* Integrated Public Data Notice Banner */}
      {showBanner && (
        <div
          className={`
            w-full py-2 px-4 text-center text-sm font-medium transition-colors border-t
            ${isDark
              ? 'bg-blue-900/30 text-blue-200 border-blue-800'
              : 'bg-brand-banner text-brand-nav border-brand-border'
            }
          `}
          role="alert"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-3 leading-tight">
            <span className="flex items-center gap-2">
              <span className="text-lg">🌍</span>
              <span>You are viewing public open source repositories.</span>
            </span>
            <span className="hidden sm:inline text-brand-link/50">|</span>
            <span className="whitespace-nowrap">
              <Link href="/" className="font-bold underline hover:no-underline decoration-2 underline-offset-2">
                Sign In
              </Link>
              {' or '}
              <Link href="/auth/signup" className="font-bold underline hover:no-underline decoration-2 underline-offset-2">
                Sign Up
              </Link>
              {' to see your organization data.'}
            </span>
          </div>
        </div>
      )}
    </div>

    {/* Breadcrumb bar: pinned to the bottom of the screen (order-last in the layout's flex column) */}
    <Suspense fallback={null}>
      <Breadcrumbs />
    </Suspense>
    </>
  )
}