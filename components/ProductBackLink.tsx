'use client'

// Screens opened from a product's tech stack carry ?product=<key>, and pass it
// on to the screens they link to, so each can lead back there.
import React from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'

/** "&product=<key>" for a link to another screen, or "" outside a product. */
export function useProductQuery (): string {
  const key = useSearchParams().get('product')
  return key ? `&product=${encodeURIComponent(key)}` : ''
}

export default function ProductBackLink () {
  const key = useSearchParams().get('product')
  return (
    <Link href={key ? `/products?id=${encodeURIComponent(key)}` : '/products'} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
      <ArrowBackIcon sx={{ fontSize: 16 }} />
      {key ? 'Product Tech Stack' : 'My Products'}
    </Link>
  )
}
