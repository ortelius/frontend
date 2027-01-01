'use client'

import React, { useEffect, useState } from 'react'
import { useSidebar } from '@/context/SidebarContext'
import { useTheme } from '@/context/ThemeContext'
import { useAuth } from '@/context/AuthContext'
import AuthProfile from '@/components/AuthProfile'
import SidebarPackageSearch, { type PackageSearchEntry } from '@/components/SidebarPackageSearch'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

// Material UI Icons
import SettingsIcon from '@mui/icons-material/Settings'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts'

import { getSidebarFilterStorageKey } from '@/lib/Orgvisibilityfilter'

const getFilterStorageKey = getSidebarFilterStorageKey

interface SidebarProps {
  filters?: {
    vulnerabilityScore: string[]
    openssfScore: string[]
    name: string
    status?: string[]
    environment?: string[]
    endpointType?: string[]
    packageFilter?: string
    searchCVE?: string
    orgVisibility?: string[]  // 'myOrgs' | 'favorites' | 'public'
  }
  setFilters?: (filters: any) => void
  selectedCategory?: string
  isLoggedIn?: boolean
  hideOrgVisibility?: boolean  // My Software view always shows monitored + owned software
  packageSearch?: PackageSearchEntry // set by pages that show package search results
}

export default function Sidebar({ filters, setFilters, selectedCategory, isLoggedIn, hideOrgVisibility, packageSearch }: SidebarProps) {
  const pathname = usePathname()
  const { isExpanded, toggleSidebar } = useSidebar()
  const { isDark } = useTheme()
  const { hasRole, user } = useAuth()
  const [isFiltersOpen, setIsFiltersOpen] = useState(true)
  const storageKey = getFilterStorageKey(selectedCategory)

  const persistFilters = (nextFilters: any) => {
    // A filter on one collection is not carried over to another.
    if (typeof window === 'undefined' || selectedCategory === 'collection') return

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextFilters))
    } catch (error) {
      console.warn('[Sidebar] Unable to save filters:', error)
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!filters || !setFilters || !selectedCategory) return

    try {
      const savedFilters = window.localStorage.getItem(storageKey)
      if (!savedFilters) return

      const parsedFilters = JSON.parse(savedFilters)
      // The release detail page opens on Critical + High every time, so a
      // previously saved severity selection must not override that default.
      if (selectedCategory === 'release-detail') delete parsedFilters.vulnerabilityScore
      setFilters((prev: any) => ({
        ...prev,
        ...parsedFilters,
      }))
    } catch (error) {
      console.warn('[Sidebar] Unable to load saved filters:', error)
    }
    // Run only when the page/category changes. Saving is handled directly in the change handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, selectedCategory])

  const isActive = (path: string) => {
    if (path === '/' && pathname !== '/') return false
    return pathname === path
  }

  const inputClasses = `w-full px-2 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
    isDark 
      ? 'bg-brand-bg border-[#475569] text-brand-text focus:ring-brand-link placeholder-gray-600' 
      : 'bg-brand-card border-brand-border text-gray-900 focus:ring-brand-link placeholder-gray-400'
  }`

  const checkboxClasses = `w-3.5 h-3.5 border rounded accent-brand-nav focus:ring-brand-nav ${
    isDark
      ? 'bg-brand-bg border-[#64748b] text-brand-nav checked:bg-brand-nav checked:border-brand-nav'
      : 'bg-brand-card border-brand-border text-brand-nav checked:bg-brand-nav checked:border-brand-nav'
  }`

  const NavItem = ({ label, subLabel, icon: Icon, path }: any) => {
    const active = isActive(path)
    return (
      <Link
        href={path}
        title={!isExpanded ? label : ''}
        className={`
          group flex items-center px-3 py-2 text-base font-medium transition-colors relative rounded-md mx-2
          ${active ? 'bg-brand-banner dark:bg-brand-link/10 text-brand-link dark:text-brand-link' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800/50 hover:text-gray-900 dark:hover:text-white'}
          ${!isExpanded ? 'justify-center' : ''}
        `}
      >
        {active && <div className="absolute left-0 top-0 bottom-0 w-1 bg-brand-solid rounded-r-sm" />}
        <Icon className={`w-6 h-6 flex-shrink-0 ${active ? 'text-brand-link dark:text-brand-link' : 'text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-200'} ${isExpanded ? 'mr-3' : ''}`} style={{ fontSize: '1.5rem' }} />
        {isExpanded && (
          <div className="flex flex-col min-w-0 overflow-hidden">
            <span className="truncate leading-tight">{label}</span>
            {subLabel && <span className={`text-sm font-normal truncate mt-0.5 ${active ? 'text-brand-link dark:text-brand-link' : 'text-gray-500 dark:text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300'}`}>{subLabel}</span>}
          </div>
        )}
      </Link>
    )
  }

  const isDetailView = selectedCategory === 'endpoint-detail' || selectedCategory === 'release-detail'
  const showNameFilter = !isDetailView
  const showStatusFilters = selectedCategory === 'image'
  const showVulnScoreFilter = selectedCategory !== 'orgs' && selectedCategory !== 'collection'
  const showOpenSSFScoreFilter = selectedCategory === 'all'
  const showDetailFilters = isDetailView || selectedCategory === 'all'
  const showFilters = filters && setFilters && selectedCategory
  const defaultOrgVisibility = isLoggedIn ? ['myOrgs', 'favorites', 'public'] : ['public']
  const currentOrgVisibility = filters?.orgVisibility ?? defaultOrgVisibility
  const hasOrgVisibilityFilterChanged = selectedCategory === 'orgs' && (
    currentOrgVisibility.length !== defaultOrgVisibility.length ||
    currentOrgVisibility.some(value => !defaultOrgVisibility.includes(value))
  )
  
  const hasActiveFilters = filters && (
    ((filters.vulnerabilityScore?.length ?? 0) > 0) ||
    ((filters.openssfScore?.length ?? 0) > 0) ||
    (filters.name !== '') ||
    ((filters.status?.length ?? 0) > 0) ||
    ((filters.environment?.length ?? 0) > 0) ||
    ((filters.endpointType?.length ?? 0) > 0) ||
    ((filters.packageFilter ?? '') !== '') ||
    ((filters.searchCVE ?? '') !== '') ||
    hasOrgVisibilityFilterChanged
  )

  const handleCheckboxChange = (category: string, value: string) => {
    if (!setFilters) return
    setFilters((prev: any) => {
      const currentValues = prev[category] || []
      const newValues = currentValues.includes(value)
        ? currentValues.filter((v: string) => v !== value)
        : [...currentValues, value]

      const nextFilters = { ...prev, [category]: newValues }
      persistFilters(nextFilters)
      return nextFilters
    })
  }

  // Well-known "select all" checkbox pattern for a filter group: unchecked
  // means no filter is applied (all results shown); checking individual boxes
  // narrows the results; the group's "All" checkbox is a shortcut that either
  // selects every option (so each box shows as explicitly checked) or clears
  // the group back to the same "show everything" state. It renders as
  // indeterminate when only some options in the group are checked.
  const toggleAllInGroup = (category: string, allValues: string[]) => {
    if (!setFilters) return
    setFilters((prev: any) => {
      const currentValues: string[] = prev[category] || []
      const allSelected = allValues.every(v => currentValues.includes(v))
      const nextFilters = { ...prev, [category]: allSelected ? [] : allValues }
      persistFilters(nextFilters)
      return nextFilters
    })
  }

  const SelectAllRow = ({ category, allValues }: { category: string; allValues: string[] }) => {
    const currentValues: string[] = (filters as any)?.[category] || []
    const allSelected = currentValues.length > 0 && allValues.every(v => currentValues.includes(v))
    const someSelected = currentValues.length > 0 && !allSelected

    return (
      <label className="flex items-center cursor-pointer group pb-1 mb-1 border-b border-brand-border dark:border-[#334155]">
        <input
          type="checkbox"
          checked={allSelected}
          ref={(el) => { if (el) el.indeterminate = someSelected }}
          onChange={() => toggleAllInGroup(category, allValues)}
          className={checkboxClasses}
        />
        <span className="ml-2 text-sm font-medium text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">
          All
        </span>
      </label>
    )
  }

  const handleTextFilterChange = (category: string, value: string) => {
    if (!setFilters) return
    setFilters((prev: any) => {
      const nextFilters = { ...prev, [category]: value }
      persistFilters(nextFilters)
      return nextFilters
    })
  }

  const clearFilters = () => {
    if (!setFilters) return

    const clearedFilters = {
      vulnerabilityScore: [],
      openssfScore: [],
      name: '',
      status: [],
      environment: [],
      endpointType: [],
      packageFilter: '',
      searchCVE: '',
      orgVisibility: defaultOrgVisibility,
    }

    persistFilters(clearedFilters)
    setFilters(clearedFilters)
  }

  return (
    <aside 
      className={`${!isExpanded ? 'w-20' : 'w-64'} border-r flex flex-col flex-shrink-0 overflow-y-auto transition-all duration-300 ease-in-out`}
      style={{ 
        backgroundColor: 'var(--color-brand-sidebar)',
        borderColor: isDark ? '#334155' : '#cbd5e1'
      }}
    >

      {/* Admin Section */}
      {hasRole(['admin']) && (
        <nav className="py-4 space-y-1" style={{ backgroundColor: 'var(--color-brand-sidebar)' }}>
          <div className={!isExpanded ? "hidden" : "px-4 mb-2 text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider"}>
            Administration
          </div>

          <NavItem
            label="User Management"
            subLabel="(Access Control)"
            icon={ManageAccountsIcon}
            path="/admin/users"
          />
          <NavItem
            label="System Settings"
            subLabel="(Config)"
            icon={SettingsIcon}
            path="/admin/settings"
          />
        </nav>
      )}

      {/* Searching needs an account. */}
      {packageSearch && user && isExpanded && <SidebarPackageSearch {...packageSearch} />}

      {/* Filters Section */}
      {showFilters && isExpanded && (
        <div 
          className="p-4 animate-fadeIn" 
          style={{ backgroundColor: 'var(--color-brand-sidebar)' }}
        >
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => setIsFiltersOpen(!isFiltersOpen)}
              className="flex items-center gap-2 hover:bg-white/60 dark:hover:bg-[#273449] p-1 -ml-1 rounded transition-colors"
            >
              <SettingsIcon sx={{ width: 18, height: 18, color: 'rgb(88, 166, 255)' }} />
              <h3 className="font-semibold text-gray-900 dark:text-brand-text text-base">Filters</h3>
              {isFiltersOpen ? <ExpandLessIcon sx={{ width: 18, height: 18 }} className="text-gray-500 dark:text-gray-400" /> : <ExpandMoreIcon sx={{ width: 18, height: 18 }} className="text-gray-500 dark:text-gray-400" />}
            </button>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="text-sm text-brand-link dark:text-brand-link hover:text-brand-link-hover dark:hover:text-brand-link-hover font-medium"
              >
                Clear
              </button>
            )}
          </div>

          {isFiltersOpen && filters && (
            <div className="space-y-6">
              {selectedCategory === 'orgs' && !hideOrgVisibility && (
                <div>
                  <label className="text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block">View</label>
                  <div className="space-y-1.5">
                    {isLoggedIn && (
                      <label className="flex items-center cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={currentOrgVisibility.includes('myOrgs')}
                          onChange={() => handleCheckboxChange('orgVisibility', 'myOrgs')}
                          className={checkboxClasses}
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">My Private Orgs</span>
                      </label>
                    )}
                    {isLoggedIn && (
                      <label className="flex items-center cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={currentOrgVisibility.includes('favorites')}
                          onChange={() => handleCheckboxChange('orgVisibility', 'favorites')}
                          className={checkboxClasses}
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">My Software</span>
                      </label>
                    )}
                    <label className="flex items-center cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={currentOrgVisibility.includes('public')}
                        onChange={() => handleCheckboxChange('orgVisibility', 'public')}
                        className={checkboxClasses}
                      />
                      <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">Public</span>
                    </label>
                  </div>
                </div>
              )}
              {showNameFilter && (
                <div>
                  <label className="text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block">Name</label>
                  <input
                    type="text"
                    value={filters.name}
                    onChange={(e) => handleTextFilterChange('name', e.target.value)}
                    placeholder="Filter by name..."
                    className={inputClasses}
                  />
                </div>
              )}
              {showStatusFilters && (
                <div>
                  <label className="text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block">Status</label>
                  <div className="space-y-1.5">
                    {['active', 'inactive', 'error'].map(status => (
                      <label key={status} className="flex items-center cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={filters.status?.includes(status) || false}
                          onChange={() => handleCheckboxChange('status', status)}
                          className={checkboxClasses}
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text capitalize">{status}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {showVulnScoreFilter && (
                <div>
                  <label className="text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block">Vulnerability Score</label>
                  <div className="space-y-1.5">
                    <SelectAllRow category="vulnerabilityScore" allValues={['critical', 'high', 'medium', 'low', 'clean']} />
                    {['critical', 'high', 'medium', 'low', 'clean'].map(severity => (
                      <label key={severity} className="flex items-center cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={filters.vulnerabilityScore?.includes(severity) || false}
                          onChange={() => handleCheckboxChange('vulnerabilityScore', severity)}
                          className={checkboxClasses}
                        />
                        <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text capitalize">{severity}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {showOpenSSFScoreFilter && (
                <div>
                  <label className="text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block">OpenSSF Score</label>
                  <div className="space-y-1.5">
                    <SelectAllRow category="openssfScore" allValues={['high', 'medium', 'low']} />
                    <label className="flex items-center cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={filters.openssfScore?.includes('high') || false}
                        onChange={() => handleCheckboxChange('openssfScore', 'high')}
                        className={checkboxClasses}
                      />
                      <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">High (8.0+)</span>
                    </label>
                    <label className="flex items-center cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={filters.openssfScore?.includes('medium') || false}
                        onChange={() => handleCheckboxChange('openssfScore', 'medium')}
                        className={checkboxClasses}
                      />
                      <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">Medium (6.0-7.9)</span>
                    </label>
                    <label className="flex items-center cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={filters.openssfScore?.includes('low') || false}
                        onChange={() => handleCheckboxChange('openssfScore', 'low')}
                        className={checkboxClasses}
                      />
                      <span className="ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">Low (&lt;6.0)</span>
                    </label>
                  </div>
                </div>
              )}

              {showDetailFilters && (
                <>
                  <div>
                    <label className="text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block">Package</label>
                    <input
                      type="text"
                      value={filters.packageFilter || ''}
                      onChange={(e) => handleTextFilterChange('packageFilter', e.target.value)}
                      placeholder="Filter by package..."
                      className={inputClasses}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block">CVE ID</label>
                    <input
                      type="text"
                      value={filters.searchCVE || ''}
                      onChange={(e) => handleTextFilterChange('searchCVE', e.target.value)}
                      placeholder="Filter by CVE ID..."
                      className={inputClasses}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Auth Slot — the sign-in form for signed-out visitors.
          Signed-in account actions (profile, sign out) and Save as SVG live in the header. */}
      {!user && (
        <div className="border-t" style={{ borderColor: isDark ? '#334155' : '#cbd5e1' }}>
          <AuthProfile isExpanded={isExpanded} />
        </div>
      )}

    </aside>
  )
}