'use client'

import React, { useState } from 'react'
import SettingsIcon from '@mui/icons-material/Settings'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import { useSidebar } from '@/context/SidebarContext'
import { useTheme } from '@/context/ThemeContext'
import { DEFAULT_FILTERS, ExposureFilters, ExposureOptions, PERIOD_LABELS, PeriodKey } from '@/lib/exposure'

const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN']

interface Props {
  filters: ExposureFilters
  setFilters: React.Dispatch<React.SetStateAction<ExposureFilters>>
  options: ExposureOptions
  customReady: boolean
}

// Filter sidebar for the New Open Source CVE Exposure. It follows the look
// and behavior of the shared Sidebar: same width, colors, "Filters" header with a Clear
// link, and it hides when the sidebar is collapsed from the header.
export default function ExposureFilterSidebar ({ filters, setFilters, options, customReady }: Props) {
  const { isExpanded } = useSidebar()
  const { isDark } = useTheme()
  const [isFiltersOpen, setIsFiltersOpen] = useState(true)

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
  const labelClasses = 'text-sm font-semibold text-gray-700 dark:text-brand-text mb-2 block'
  const optionText = 'ml-2 text-sm text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text'

  const set = <K extends keyof ExposureFilters>(k: K, v: ExposureFilters[K]) => setFilters(f => ({ ...f, [k]: v }))

  const hasActiveFilters =
    filters.period !== DEFAULT_FILTERS.period || filters.start !== '' || filters.end !== '' ||
    filters.org !== '' || filters.project !== '' || filters.severities.length > 0

  const allSelected = filters.severities.length === SEVERITIES.length
  const someSelected = filters.severities.length > 0 && !allSelected
  const toggleSeverity = (s: string) =>
    set('severities', filters.severities.includes(s) ? filters.severities.filter(x => x !== s) : [...filters.severities, s])

  return (
    <aside
      className={`${!isExpanded ? 'w-20' : 'w-64'} border-r flex flex-col flex-shrink-0 overflow-y-auto transition-all duration-300 ease-in-out`}
      style={{ backgroundColor: 'var(--color-brand-sidebar)', borderColor: isDark ? '#334155' : '#cbd5e1' }}
    >
      {isExpanded && (
        <div className="p-4 animate-fadeIn" style={{ backgroundColor: 'var(--color-brand-sidebar)' }}>
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => setIsFiltersOpen(!isFiltersOpen)}
              className="flex items-center gap-2 hover:bg-white/60 dark:hover:bg-[#273449] p-1 -ml-1 rounded transition-colors"
            >
              <SettingsIcon sx={{ width: 18, height: 18, color: 'rgb(88, 166, 255)' }} />
              <h3 className="font-semibold text-gray-900 dark:text-brand-text text-base">Filters</h3>
              {isFiltersOpen
                ? <ExpandLessIcon sx={{ width: 18, height: 18 }} className="text-gray-500 dark:text-gray-400" />
                : <ExpandMoreIcon sx={{ width: 18, height: 18 }} className="text-gray-500 dark:text-gray-400" />}
            </button>
            {hasActiveFilters && (
              <button
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="text-sm text-brand-link dark:text-brand-link hover:text-brand-link-hover dark:hover:text-brand-link-hover font-medium"
              >
                Clear
              </button>
            )}
          </div>

          {isFiltersOpen && (
            <div className="space-y-6">
              <div>
                <label htmlFor="exp-period" className={labelClasses}>Reporting period</label>
                <select id="exp-period" className={inputClasses} value={filters.period} onChange={e => set('period', e.target.value as PeriodKey)}>
                  {(Object.keys(PERIOD_LABELS) as PeriodKey[]).map(k => <option key={k} value={k}>{PERIOD_LABELS[k]}</option>)}
                </select>
                {filters.period === 'custom' && (
                  <div className="mt-2 space-y-2">
                    <label className="block text-xs text-gray-600 dark:text-gray-400">From
                      <input type="date" className={`${inputClasses} mt-1`} value={filters.start} max={filters.end || undefined} onChange={e => set('start', e.target.value)} />
                    </label>
                    <label className="block text-xs text-gray-600 dark:text-gray-400">To
                      <input type="date" className={`${inputClasses} mt-1`} value={filters.end} min={filters.start || undefined} onChange={e => set('end', e.target.value)} />
                    </label>
                    {!customReady && <p className="text-xs text-sev-high-solid">Choose a start date before the end date to run a custom range.</p>}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="exp-project" className={labelClasses}>Project or package</label>
                <select id="exp-project" className={inputClasses} value={filters.project} onChange={e => set('project', e.target.value)}>
                  <option value="">All projects</option>
                  {options.projects.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>

              <div>
                <span className={labelClasses}>Severity</span>
                <div className="space-y-1.5">
                  <label className="flex items-center cursor-pointer group pb-1 mb-1 border-b border-brand-border dark:border-[#334155]">
                    <input
                      type="checkbox" checked={allSelected} className={checkboxClasses}
                      ref={(el) => { if (el) el.indeterminate = someSelected }}
                      onChange={() => set('severities', allSelected ? [] : [...SEVERITIES])}
                    />
                    <span className="ml-2 text-sm font-medium text-gray-700 dark:text-brand-text group-hover:text-gray-900 dark:group-hover:text-brand-text">All</span>
                  </label>
                  {SEVERITIES.map(sv => (
                    <label key={sv} className="flex items-center cursor-pointer group">
                      <input type="checkbox" checked={filters.severities.includes(sv)} onChange={() => toggleSeverity(sv)} className={checkboxClasses} />
                      <span className={`${optionText} capitalize`}>{sv.toLowerCase()}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  )
}
