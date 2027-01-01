'use client'

// The package search in the side bar. The results need more room than it has, so
// they are shown on the page itself.
import React, { useState } from 'react'
import { useRouter } from 'next/navigation'

export interface PackageSearchEntry {
  label: string
  href: string // the page that shows the results
}

export default function SidebarPackageSearch ({ label, href }: PackageSearchEntry) {
  const router = useRouter()
  const [question, setQuestion] = useState('')

  const search = (event: React.FormEvent) => {
    event.preventDefault()
    router.push(`${href}${href.includes('?') ? '&' : '?'}q=${encodeURIComponent(question.trim())}`)
  }

  return (
    <form onSubmit={search} className="space-y-2 border-b border-brand-border p-4">
      <label className="block text-sm font-semibold text-brand-text">
        {label}
        <input
          className="mt-1 w-full rounded-md border border-brand-border bg-brand-card px-2 py-1.5 text-sm font-normal text-brand-text"
          value={question} onChange={e => setQuestion(e.target.value)} required
          placeholder="Where is log4j?"
        />
      </label>
      <button type="submit" className="w-full rounded-md bg-brand-nav px-3 py-1.5 text-sm font-semibold text-white! hover:opacity-90 disabled:opacity-50" disabled={question.trim() === ''}>
        Search
      </button>
    </form>
  )
}
