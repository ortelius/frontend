'use client'

import React from 'react'
import SearchIcon from '@mui/icons-material/Search'
import CloseIcon from '@mui/icons-material/Close'
import { getSidebarFilterStorageKey } from '@/lib/Orgvisibilityfilter'

export type OrgSortKey = 'risk' | 'vulnerabilities' | 'dependencies' | 'name'

export const ORG_SORT_OPTIONS: { value: OrgSortKey; label: string }[] = [
  { value: 'risk', label: 'Highest risk first' },
  { value: 'vulnerabilities', label: 'Most vulnerabilities' },
  { value: 'dependencies', label: 'Most dependencies' },
  { value: 'name', label: 'Name (A–Z)' },
]

export interface OrgFilters {
  vulnerabilityScore: string[]
  openssfScore: string[]
  name: string
  orgVisibility: string[] // 'myOrgs' | 'favorites' | 'public'
}

const VIEW_OPTIONS = [
  { key: 'myOrgs', label: 'My orgs', requiresLogin: true },
  { key: 'favorites', label: 'My Software', requiresLogin: true },
  { key: 'public', label: 'Public', requiresLogin: false },
]

interface OrgToolbarProps {
  filters: OrgFilters
  setFilters: React.Dispatch<React.SetStateAction<OrgFilters>>
  isLoggedIn: boolean
  sortBy: OrgSortKey
  onSortChange: (sort: OrgSortKey) => void
  shownCount: number
  totalCount: number
}

export default function OrgToolbar({
  filters,
  setFilters,
  isLoggedIn,
  sortBy,
  onSortChange,
  shownCount,
  totalCount,
}: OrgToolbarProps) {
  const defaultVisibility = isLoggedIn ? ['myOrgs', 'favorites', 'public'] : ['public']

  // Saved under the same key the sidebar used, so choices people already made
  // carry over, and setAllOrgVisibilityChecked() keeps working.
  const updateFilters = (updater: (prev: OrgFilters) => OrgFilters) => {
    setFilters(prev => {
      const next = updater(prev)
      try {
        window.localStorage.setItem(getSidebarFilterStorageKey('orgs'), JSON.stringify(next))
      } catch (error) {
        console.warn('[OrgToolbar] Unable to save filters:', error)
      }
      return next
    })
  }

  const toggleView = (key: string) => {
    updateFilters(prev => ({
      ...prev,
      orgVisibility: prev.orgVisibility.includes(key)
        ? prev.orgVisibility.filter(v => v !== key)
        : [...prev.orgVisibility, key],
    }))
  }

  const clearAll = () => {
    updateFilters(prev => ({
      ...prev,
      vulnerabilityScore: [],
      openssfScore: [],
      name: '',
      orgVisibility: defaultVisibility,
    }))
  }

  // Only count the views this person can actually choose from, so signed-out
  // visitors (who only see "Public") don't get a Clear link for nothing.
  const selectableViews = VIEW_OPTIONS.filter(opt => !opt.requiresLogin || isLoggedIn).map(opt => opt.key)
  const hasActiveFilters =
    filters.name !== '' ||
    selectableViews.some(key => !filters.orgVisibility.includes(key))

  const countLabel = `${shownCount === totalCount ? shownCount : `${shownCount} of ${totalCount}`} ${
    totalCount === 1 ? 'organization' : 'organizations'
  }`

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <div className="relative flex-1 min-w-[220px] max-w-md">
        <SearchIcon
          sx={{ fontSize: 18 }}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
        />
        <input
          type="text"
          value={filters.name}
          onChange={e => updateFilters(prev => ({ ...prev, name: e.target.value }))}
          placeholder="Search organizations"
          aria-label="Search organizations"
          className="w-full h-9 pl-9 pr-8 text-[13px] rounded-md border border-brand-border bg-brand-card dark:bg-brand-inset text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-link"
        />
        {filters.name !== '' && (
          <button
            onClick={() => updateFilters(prev => ({ ...prev, name: '' }))}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-gray-400 hover:text-gray-600"
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </button>
        )}
      </div>

      <div role="group" aria-label="Show organizations" className="flex items-center gap-2">
        {VIEW_OPTIONS.filter(opt => !opt.requiresLogin || isLoggedIn).map(opt => {
          const active = filters.orgVisibility.includes(opt.key)
          return (
            <button
              key={opt.key}
              onClick={() => toggleView(opt.key)}
              aria-pressed={active}
              className={`h-9 px-3 rounded-full border text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-link ${
                active
                  ? 'bg-brand-banner text-brand-link-hover border-brand-border'
                  : 'bg-brand-card dark:bg-brand-card text-gray-600 border-brand-border hover:bg-brand-bg'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
        {hasActiveFilters && (
          <button
            onClick={clearAll}
            className="h-9 px-2 text-[13px] font-medium text-brand-link hover:text-brand-link-hover hover:underline"
          >
            Clear
          </button>
        )}
      </div>

      <div className="ml-auto flex items-center gap-4">
        <span className="text-[12px] text-gray-500 tabular-nums" aria-live="polite">
          {countLabel}
        </span>
        <label className="flex items-center gap-2 text-[13px] text-gray-600">
          Sort by
          <select
            value={sortBy}
            onChange={e => onSortChange(e.target.value as OrgSortKey)}
            className="h-9 pl-3 pr-8 text-[13px] rounded-md border border-brand-border bg-brand-card dark:bg-brand-inset text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-link"
          >
            {ORG_SORT_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}
