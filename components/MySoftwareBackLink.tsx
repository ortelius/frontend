'use client'

import React from 'react'
import Link from 'next/link'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useInDiscover } from '@/context/DeploymentsContext'
import { useMember } from '@/lib/useMember'

// Without an organization there is no My Software, so go back to the catalog.
export default function MySoftwareBackLink () {
  const { isMember, isLoading } = useMember()
  const inDiscover = useInDiscover()
  const discover = inDiscover || (!isLoading && !isMember)
  return (
    <Link href={discover ? '/?view=discover' : '/?view=mine'} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
      <ArrowBackIcon sx={{ fontSize: 16 }} />
      {discover ? 'Discover Software' : 'My Software'}
    </Link>
  )
}
