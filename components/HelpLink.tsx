'use client'

// The Help button at the bottom right of every page. It opens the guide for
// the screen in view.
import React, { Suspense } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined'
import { useAuth } from '@/context/AuthContext'

const GUIDES = 'https://docs.ortelius.io/guides/'
const LOG_IN = 'start-here/log-in-for-the-first-time/'
const EXPOSURE = 'using-ortelius/exposure-reports/'
const INVESTIGATE = 'using-ortelius/investigate-vulnerabilities/'
const ENDPOINTS = 'configure-ortelius/configure-endpoints/'

/** Guide section by the first part of the path. */
const SECTIONS: Record<string, string> = {
  auth: LOG_IN,
  invitation: LOG_IN,
  'reset-password': LOG_IN,
  products: 'using-ortelius/my-products/',
  roles: 'configure-ortelius/manage-users-and-roles/',
  orgs: 'configure-ortelius/manage-organizations/',
  organization: 'using-ortelius/my-software/',
  'suggested-organizations': 'using-ortelius/my-software/',
  welcome: 'integrations/github-integration/onboard-repositories/',
  profile: 'integrations/github-integration/connect-github/',
  'post-deployment': EXPOSURE,
  'vulnerability-exposure-index': EXPOSURE,
  'cve-metrics': 'using-ortelius/read-your-dashboard/',
  dashboard: 'using-ortelius/read-your-dashboard/',
  releases: INVESTIGATE,
  release: INVESTIGATE,
  vulnerabilities: INVESTIGATE,
  vulnerability: INVESTIGATE,
  mitigations: INVESTIGATE,
  endpoints: ENDPOINTS,
  endpoint: ENDPOINTS
}

function Button ({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Help for this page (opens in a new tab)"
      className="fixed bottom-1 right-3 z-50 inline-flex items-center gap-1 rounded-full border border-brand-border bg-brand-card px-3 py-1 text-xs font-semibold text-brand-text shadow-md hover:bg-brand-raised focus-visible:ring-2 focus-visible:ring-brand-link"
    >
      <HelpOutlineIcon sx={{ fontSize: 16 }} aria-hidden="true" />
      Help
    </a>
  )
}

function PageHelp () {
  const section = usePathname().split('/')[1]
  const view = useSearchParams().get('view')
  const { user } = useAuth()
  // The home page is My Software when signed in, otherwise Discover Software.
  const home = user && view !== 'discover' ? 'using-ortelius/my-software/' : 'using-ortelius/discover-software/'
  return <Button href={GUIDES + (section ? SECTIONS[section] ?? '' : home)} />
}

export default function HelpLink () {
  return (
    <Suspense fallback={<Button href={GUIDES} />}>
      <PageHelp />
    </Suspense>
  )
}
