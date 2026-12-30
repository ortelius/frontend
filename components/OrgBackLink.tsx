import React from 'react'
import Link from 'next/link'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import MySoftwareBackLink from './MySoftwareBackLink'
import { useInDiscover } from '@/context/DeploymentsContext'

// Back to the organization's screen, or to My Software when none is selected.
export default function OrgBackLink ({ org }: { org: string }) {
  const from = useInDiscover() ? '&from=discover' : ''
  if (!org) return <MySoftwareBackLink />
  return (
    <Link href={`/organization?org=${encodeURIComponent(org)}${from}`} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
      <ArrowBackIcon sx={{ fontSize: 16 }} />
      Organization Details
    </Link>
  )
}
