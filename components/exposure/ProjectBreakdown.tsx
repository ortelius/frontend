'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { ProjectCount, fmtInt } from '@/lib/exposure'
import { useProductQuery } from '@/components/ProductBackLink'

const LINK = 'text-brand-link hover:text-brand-link-hover hover:underline break-words'

/** Drop-down list of the projects behind a "CVEs since ..." card, linking to their detail pages. */
export default function ProjectBreakdown ({ label, projects }: { label: string; projects: ProjectCount[] }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const product = useProductQuery()

  // Close on a click outside or on Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (projects.length === 0) return null

  return (
    <div ref={root} className="relative mt-3">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-brand-border px-3 py-2 text-sm text-brand-text-soft hover:bg-brand-bg"
      >
        <span>{label} ({fmtInt(projects.length)})</span>
        <ExpandMoreIcon sx={{ fontSize: 18 }} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
      </button>
      {open && (
        <ul className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-brand-border bg-white dark:bg-brand-card shadow-lg divide-y divide-brand-border">
          <li className="px-3 py-2 text-xs text-brand-muted">Shared CVEs appear under each project but count once in the total.</li>
          {projects.map(p => (
            <li key={`${p.org}/${p.project}`} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
              <div className="min-w-0">
                <Link href={`/release/${encodeURIComponent(p.project)}?version=${encodeURIComponent(p.version)}${product}`} className={`font-medium ${LINK}`}>
                  {p.project} {p.version}
                </Link>
                <p className="text-xs text-brand-muted break-words">
                  {p.org}
                  {p.endpoint && <> · Deployed to <Link href={`/endpoint/${encodeURIComponent(p.endpoint)}?${product.slice(1)}`} className={LINK}>{p.endpoint}</Link></>}
                </p>
              </div>
              <span className="shrink-0 font-semibold text-brand-text">{fmtInt(p.count)} {p.count === 1 ? 'CVE' : 'CVEs'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}