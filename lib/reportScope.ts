// What a report covers: one product's components when the URL has
// ?product=<key>, otherwise the selected organization.

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { useOrg } from '@/context/OrgContext'
import { fetchProduct } from './products'
import { useWaitCursor } from '@/context/WaitCursorContext'

export interface ReportScope {
  productKey: string | null
  ready: boolean // false until there is something safe to query
  org: string
  names?: string[] // the product's components
  label: string
  message: string | null // why a product is not ready
}

export function useReportScope (): ReportScope {
  const productKey = useSearchParams().get('product')
  const { selectedOrg } = useOrg()
  const { user, isLoading } = useAuth()
  const [product, setProduct] = useState<{ key: string, name: string, names: string[] }>()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!productKey || !user) return
    let cancelled = false
    setError(null)
    fetchProduct(productKey)
      .then(p => {
        if (!cancelled) setProduct({ key: productKey, name: p.name, names: p.releases.filter(r => r.available).map(r => r.name) })
      })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the product') })
    return () => { cancelled = true }
  }, [productKey, user])

  const signedOut = !isLoading && !user
  useWaitCursor(!!productKey && !signedOut && !error && product?.key !== productKey)

  // Memoized so reports can use the scope as an effect dependency.
  return useMemo(() => {
    if (!productKey) return { productKey, ready: !!selectedOrg, org: selectedOrg ?? '', label: selectedOrg ?? '', message: null }
    const ready = !!user && product?.key === productKey
    return {
      productKey,
      ready,
      org: '', // a product spans organizations
      names: ready ? product.names : undefined,
      label: ready ? product.name : '',
      message: ready ? null : signedOut ? 'Sign in to view this product.' : error ?? 'Beaming up product…'
    }
  }, [productKey, selectedOrg, user, signedOut, product, error])
}
