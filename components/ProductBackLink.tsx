import React from 'react'
import Link from 'next/link'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'

export default function ProductBackLink ({ productKey }: { productKey: string }) {
  return (
    <Link href={`/products?id=${encodeURIComponent(productKey)}`} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
      <ArrowBackIcon sx={{ fontSize: 16 }} />
      Back to product
    </Link>
  )
}
