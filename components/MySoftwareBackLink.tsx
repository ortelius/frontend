import React from 'react'
import Link from 'next/link'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'

export default function MySoftwareBackLink () {
  return (
    <Link href="/?view=mine" className="flex w-fit items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
      <ArrowBackIcon sx={{ fontSize: 16 }} />
      My Software
    </Link>
  )
}
