'use client'

import React from 'react'
import Link from 'next/link'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useAuth } from '@/context/AuthContext'

// Signed-out visitors have no My Software, so they go back to the catalog.
export default function MySoftwareBackLink () {
  const { user, isLoading } = useAuth()
  const discover = !isLoading && !user
  return (
    <Link href={discover ? '/?view=discover' : '/?view=mine'} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
      <ArrowBackIcon sx={{ fontSize: 16 }} />
      {discover ? 'Discover Software' : 'My Software'}
    </Link>
  )
}
