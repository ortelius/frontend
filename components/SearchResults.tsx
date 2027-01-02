'use client'

import { useShowDeployments } from '@/context/DeploymentsContext'
import { useWaitCursor } from '@/context/WaitCursorContext'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useOrg } from '@/context/OrgContext'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import HubIcon from '@mui/icons-material/Hub'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'

import {
  graphqlQuery,
  GET_AFFECTED_RELEASES,
  GET_SYNCED_ENDPOINTS,
  GET_VULNERABILITIES,
} from '@/lib/graphql'
import {
  GetAffectedReleasesResponse,
  GetSyncedEndpointsResponse,
  GetVulnerabilitiesResponse,
  ImageData,
  SyncedEndpoint,
  Mitigation,
} from '@/lib/types'
import { transformAffectedReleasesToImageData, buildReleaseSearchIndex, getRelativeTime } from '@/lib/dataTransform'

export type SearchCategory = 'image' | 'all' | 'mitigations' | 'plugin';

interface SearchResultsProps {
  query: string
  category: SearchCategory
  filters: {
    vulnerabilityScore: string[]
    openssfScore: string[]
    name: string
    status?: string[]
    environment?: string[]
    endpointType?: string[]
    packageFilter?: string
    searchCVE?: string
  }
  // Combined "Published Releases and Deployments" screen. When onGroupByChange
  // is supplied, both releases and endpoints are loaded together and the
  // Group by toggle switches between the release view and the endpoint view.
  groupBy?: 'release' | 'endpoint'
  onGroupByChange?: (group: 'release' | 'endpoint') => void
  // Limits the combined screen to one product's components.
  product?: { name: string, components: string[] }
}

type DeploymentFilter = 'all' | 'deployed' | 'undeployed'

const mockMitigations: Mitigation[] = [
  {
    cve_id: 'GHSA-f82v-jwr5-mffw',
    summary: 'Authorization Bypass in Next.js Middleware',
    severity_score: 9.1,
    severity_rating: 'CRITICAL',
    package: 'pkg:npm/next',
    affected_version: '14.2.5',
    full_purl: 'pkg:npm/next@14.2.5',
    fixed_in: ['14.2.25'],
    affected_releases: 12,
    affected_endpoints: 45,
  },
  {
    cve_id: 'GHSA-gp8f-8m3g-qvj9',
    summary: 'Next.js Cache Poisoning',
    severity_score: 8.7,
    severity_rating: 'HIGH',
    package: 'pkg:npm/next',
    affected_version: '14.2.5',
    full_purl: 'pkg:npm/next@14.2.5',
    fixed_in: ['14.2.10'],
    affected_releases: 8,
    affected_endpoints: 32,
  },
  {
    cve_id: 'GHSA-7gfc-8cq8-jh5f',
    summary: 'Next.js authorization bypass vulnerability',
    severity_score: 7.5,
    severity_rating: 'HIGH',
    package: 'pkg:npm/next',
    affected_version: '14.2.5',
    full_purl: 'pkg:npm/next@14.2.5',
    fixed_in: ['14.2.15'],
    affected_releases: 15,
    affected_endpoints: 58,
  },
]

// Logo for a release card: the GitHub avatar of the owner in "owner/repo".
// Renders nothing when the name has no owner or the image fails to load.
function ReleaseLogo({ name, size = 32 }: { name: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  const owner = name && name.includes('/') ? name.split('/')[0] : ''
  if (!owner || failed) return null
  return (
    <img
      src={`https://github.com/${encodeURIComponent(owner)}.png?size=64`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className="rounded-md object-cover flex-shrink-0"
      style={{ width: size, height: size }}
    />
  )
}

export default function SearchResults({ query, category, filters, groupBy, onGroupByChange, product }: SearchResultsProps) {
  const router = useRouter()
  const isCombined = onGroupByChange !== undefined
  const { selectedOrg } = useOrg()
  const showDeployments = useShowDeployments()
  
  const [results, setResults] = useState<ImageData[]>([])
  const [releaseSearchIndex, setReleaseSearchIndex] = useState<{
    packagesByRelease: Map<string, Set<string>>
    cvesByRelease: Map<string, Set<string>>
  }>({ packagesByRelease: new Map(), cvesByRelease: new Map() })
  const [endpointResults, setEndpointResults] = useState<SyncedEndpoint[]>([])
  const [vulnerabilityResults, setVulnerabilityResults] = useState<Mitigation[]>([])
  const [mockMitigationList, setMockMitigationList] = useState<Mitigation[]>([])
  const [loading, setLoading] = useState(false)
  useWaitCursor(loading)
  const [error, setError] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(12)
  const [selectedMitigations, setSelectedMitigations] = useState<Set<string>>(new Set())
  const [showActionMenu, setShowActionMenu] = useState(false)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [deploymentFilter, setDeploymentFilter] = useState<DeploymentFilter>('all')
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fetchDataForCategory = async () => {
      try {
        setLoading(true)
        setError(null)

        // A product spans organizations, so the selected org does not apply.
        const orgParam = product ? "" : selectedOrg || ""

        if (isCombined) {
          // Combined screen: load releases and endpoints together so switching
          // the Group by toggle is instant and each side can show the other.
          const [releasesResponse, endpointsResponse] = await Promise.all([
            graphqlQuery<GetAffectedReleasesResponse>(
              GET_AFFECTED_RELEASES,
              { severity: 'NONE', limit: 1000, org: orgParam }
            ),
            graphqlQuery<GetSyncedEndpointsResponse>(
              GET_SYNCED_ENDPOINTS,
              { limit: 1000, org: orgParam, names: product?.components }
            ),
          ])
          const components = product && new Set(product.components)
          const releases = releasesResponse.affectedReleases.filter(r => !components || components.has(r.release_name))
          setResults(transformAffectedReleasesToImageData(releases))
          setReleaseSearchIndex(buildReleaseSearchIndex(releases))
          setEndpointResults(endpointsResponse.syncedEndpoints)
          return
        }

        switch (category) {
          case 'all':
            const releasesResponse = await graphqlQuery<GetAffectedReleasesResponse>(
              GET_AFFECTED_RELEASES,
              { severity: 'NONE', limit: 1000, org: orgParam }
            )
            const names = product && new Set(product.components)
            const listed = releasesResponse.affectedReleases.filter(r => !names || names.has(r.release_name))
            setResults(transformAffectedReleasesToImageData(listed))
            setReleaseSearchIndex(buildReleaseSearchIndex(listed))
            break

          case 'image':
            const endpointsResponse = await graphqlQuery<GetSyncedEndpointsResponse>(
              GET_SYNCED_ENDPOINTS,
              { limit: 1000, org: orgParam }
            )
            setEndpointResults(endpointsResponse.syncedEndpoints)
            break

          case 'plugin':
            const vulnerabilitiesResponse = await graphqlQuery<GetVulnerabilitiesResponse>(
              GET_VULNERABILITIES, 
              { limit: 1000, org: orgParam }
            )
            setVulnerabilityResults(vulnerabilitiesResponse.vulnerabilities)
            break

          case 'mitigations':
            setMockMitigationList(mockMitigations)
            break
        }
      } catch (err) {
        console.error(`Error fetching ${category} data:`, err)
        setError(err instanceof Error ? err.message : 'Failed to fetch data')
      } finally {
        setLoading(false)
      }
    }

    fetchDataForCategory()
  }, [isCombined ? 'combined' : category, selectedOrg, product])

  useEffect(() => {
    setCurrentPage(1)
    setSelectedMitigations(new Set())
    setShowActionMenu(false)
  }, [query, filters, category, selectedOrg, deploymentFilter])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowActionMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const toggleMitigation = (cveId: string) => {
    const newSelected = new Set(selectedMitigations)
    if (newSelected.has(cveId)) {
      newSelected.delete(cveId)
    } else {
      newSelected.add(cveId)
    }
    setSelectedMitigations(newSelected)
  }

  const toggleAll = () => {
    const allFilteredMitigations = getFilteredData() as Mitigation[]
    if (selectedMitigations.size === allFilteredMitigations.length) {
      setSelectedMitigations(new Set())
    } else {
      setSelectedMitigations(new Set(allFilteredMitigations.map(m => m.cve_id)))
    }
  }

  const handleAction = (action: string) => {
    setShowActionMenu(false)
    alert(`Successfully created ${selectedMitigations.size} ${action}(s)`)
  }

  const handleTakeAction = () => {
    if (selectedMitigations.size > 0) {
      setShowActionMenu(!showActionMenu)
    }
  }

  const toggleExpanded = (key: string) => {
    setExpandedKeys(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // Which endpoints run each published release (by release name), and which
  // version each one is running. Built from the endpoints' own release lists.
  const endpointsByRelease = new Map<string, Array<{ endpoint: SyncedEndpoint; version: string }>>()
  if (isCombined) {
    endpointResults.forEach(endpoint => {
      (endpoint.releases || []).forEach(r => {
        const list = endpointsByRelease.get(r.release_name) ?? []
        if (!list.some(d => d.endpoint.endpoint_name === endpoint.endpoint_name && d.version === r.release_version)) {
          list.push({ endpoint, version: r.release_version })
        }
        endpointsByRelease.set(r.release_name, list)
      })
    })
  }
  const latestVersionByRelease = new Map<string, string>(results.map(r => [r.name, r.version] as [string, string]))
  const isDeployed = (releaseName: string) => (endpointsByRelease.get(releaseName)?.length ?? 0) > 0
  const deployedReleaseCount = results.filter(r => isDeployed(r.name)).length
  const undeployedReleaseCount = results.length - deployedReleaseCount

  const getFilteredData = () => {
    const queryLower = query.toLowerCase()
    const nameLower = filters.name.toLowerCase()

    if (category === 'image') {
      return endpointResults.filter(endpoint => {
        if (query && !endpoint.endpoint_name.toLowerCase().includes(queryLower) && !endpoint.endpoint_url.toLowerCase().includes(queryLower)) return false
        if (filters.name && !endpoint.endpoint_name.toLowerCase().includes(nameLower)) return false
        if (filters.status && filters.status.length > 0 && !filters.status.some(s => endpoint.status.toLowerCase() === s.toLowerCase())) return false
        if (filters.environment && filters.environment.length > 0 && !filters.environment.some(e => endpoint.environment.toLowerCase() === e.toLowerCase())) return false
        if (filters.endpointType && filters.endpointType.length > 0 && !filters.endpointType.some(t => endpoint.endpoint_type.toLowerCase() === t.toLowerCase())) return false
        if (filters.vulnerabilityScore.length > 0) {
          const hasNoVulnerabilities = endpoint.total_vulnerabilities.critical === 0 && endpoint.total_vulnerabilities.high === 0 && endpoint.total_vulnerabilities.medium === 0 && endpoint.total_vulnerabilities.low === 0
          const matchesFilter = filters.vulnerabilityScore.some(filter => {
            if (filter === 'clean') return hasNoVulnerabilities
            if (filter === 'critical') return endpoint.total_vulnerabilities.critical > 0
            if (filter === 'high') return endpoint.total_vulnerabilities.high > 0
            if (filter === 'medium') return endpoint.total_vulnerabilities.medium > 0
            if (filter === 'low') return endpoint.total_vulnerabilities.low > 0
            return false
          })
          if (!matchesFilter) return false
        }
        return true
      })
    }

    if (category === 'plugin') {
      return vulnerabilityResults.filter(vuln => {
        if (query && !vuln.cve_id.toLowerCase().includes(queryLower) && !vuln.summary.toLowerCase().includes(queryLower)) return false
        if (filters.name && !vuln.cve_id.toLowerCase().includes(nameLower)) return false
        if (filters.vulnerabilityScore.length > 0) {
          if (filters.vulnerabilityScore.includes('clean') && filters.vulnerabilityScore.length === 1) return false
          const severities = filters.vulnerabilityScore.filter(f => f !== 'clean')
          if (severities.length > 0 && !severities.some(f => vuln.severity_rating.toLowerCase() === f.toLowerCase())) return false
        }
        return true
      })
    }

    if (category === 'mitigations') {
      return mockMitigationList.filter(mit => {
        if (query && !mit.cve_id.toLowerCase().includes(queryLower) && !mit.summary.toLowerCase().includes(queryLower)) return false
        if (filters.name && !mit.cve_id.toLowerCase().includes(nameLower)) return false
        if (filters.vulnerabilityScore.length > 0) {
          if (filters.vulnerabilityScore.includes('clean')) return false
          if (!filters.vulnerabilityScore.some(f => mit.severity_rating.toLowerCase() === f.toLowerCase())) return false
        }
        return true
      })
    }

    return results.filter(result => {
      if (query && !result.name.toLowerCase().includes(queryLower) && !result.description.toLowerCase().includes(queryLower)) return false
      if (isCombined && deploymentFilter === 'deployed' && !isDeployed(result.name)) return false
      if (isCombined && deploymentFilter === 'undeployed' && isDeployed(result.name)) return false
      if (filters.name && !result.name.toLowerCase().includes(nameLower)) return false
      if (filters.vulnerabilityScore.length > 0) {
        const hasNoVulnerabilities = result.vulnerabilities.critical === 0 && result.vulnerabilities.high === 0 && result.vulnerabilities.medium === 0 && result.vulnerabilities.low === 0
        const matchesFilter = filters.vulnerabilityScore.some(filter => {
          if (filter === 'clean') return hasNoVulnerabilities
          if (filter === 'critical') return result.vulnerabilities.critical > 0
          if (filter === 'high') return result.vulnerabilities.high > 0
          if (filter === 'medium') return result.vulnerabilities.medium > 0
          if (filter === 'low') return result.vulnerabilities.low > 0
          return false
        })
        if (!matchesFilter) return false
      }
      if (filters.openssfScore.length > 0) {
        const matchesFilter = filters.openssfScore.some(filter => {
          if (filter === 'high') return result.openssfScore >= 8.0
          if (filter === 'medium') return result.openssfScore >= 6.0 && result.openssfScore < 8.0
          if (filter === 'low') return result.openssfScore < 6.0
          return false
        })
        if (!matchesFilter) return false
      }
      if (filters.packageFilter) {
        const packageLower = filters.packageFilter.toLowerCase()
        const packages = releaseSearchIndex.packagesByRelease.get(result.name)
        const hasMatch = packages && Array.from(packages).some(pkg => pkg.toLowerCase().includes(packageLower))
        if (!hasMatch) return false
      }
      if (filters.searchCVE) {
        const cveLower = filters.searchCVE.toLowerCase()
        const cves = releaseSearchIndex.cvesByRelease.get(result.name)
        const hasMatch = cves && Array.from(cves).some(cve => cve.toLowerCase().includes(cveLower))
        if (!hasMatch) return false
      }
      return true
    })
  }

  const filteredData = getFilteredData()

  // When every release belongs to the same owner, show that owner's logo once in
  // the page title instead of repeating it on every card.
  const releaseOwners = category === 'all'
    ? new Set((filteredData as ImageData[]).map(r => (r.name?.includes('/') ? r.name.split('/')[0] : '')))
    : new Set<string>()
  const sharedOwner = releaseOwners.size === 1 ? Array.from(releaseOwners)[0] : ''
  const totalPages = Math.ceil(filteredData.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedData = filteredData.slice(startIndex, endIndex)

  const getPageNumbers = () => {
    const pages: (number | string)[] = []
    const maxVisiblePages = 7
    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) pages.push(i)
    } else {
      pages.push(1)
      if (currentPage > 3) pages.push('...')
      const start = Math.max(2, currentPage - 1)
      const end = Math.min(totalPages - 1, currentPage + 1)
      for (let i = start; i <= end; i++) pages.push(i)
      if (currentPage < totalPages - 2) pages.push('...')
      pages.push(totalPages)
    }
    return pages
  }

  const handleCardClick = (item: any) => {
    if (category === 'image') {
      const endpoint = item as SyncedEndpoint
      router.push(`/endpoint/${encodeURIComponent(endpoint.endpoint_name)}`)
    } else if (category === 'all') {
      const release = item as ImageData
      router.push(`/release/${encodeURIComponent(release.name)}?version=${encodeURIComponent(release.version)}`)
    }
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const getSeverityColor = (rating: string) => {
    switch (rating.toLowerCase()) {
      case 'critical': return 'bg-sev-critical-bg text-sev-critical-text border-sev-critical-border'
      case 'high': return 'bg-sev-high-bg text-sev-high-text border-sev-high-border'
      case 'medium': return 'bg-sev-medium-bg text-sev-medium-text border-sev-medium-border'
      case 'low': return 'bg-sev-low-bg text-sev-low-text border-sev-low-border'
      default: return 'bg-brand-bg text-gray-800 border-brand-border'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active': return 'bg-green-100 text-green-800'
      case 'inactive': return 'bg-brand-bg text-gray-800'
      case 'error': return 'bg-red-100 text-red-800'
      default: return 'bg-brand-bg text-gray-800'
    }
  }

  const getEnvironmentColor = (environment: string) => {
    const envLower = environment.toLowerCase()
    if (envLower === 'production' || envLower === 'prod') return 'bg-red-100 text-red-800'
    if (envLower === 'staging' || envLower === 'stage') return 'bg-orange-100 text-orange-800'
    if (envLower === 'development' || envLower === 'dev') return 'bg-brand-banner text-brand-link-hover'
    if (envLower === 'test' || envLower === 'testing') return 'bg-purple-100 text-purple-800'
    return 'bg-brand-bg text-gray-800'
  }

  const getCategoryTitle = () => {
    if (isCombined && (category === 'image' || category === 'all')) return 'Published Releases and Deployments'
    if (category === 'image') return 'Deployment Endpoints'
    if (category === 'all') return 'Published Releases'
    if (category === 'plugin') return 'Vulnerabilities'
    if (category === 'mitigations') return 'Mitigations'
    return 'Results'
  }

  // Distinguish "nothing matched the current search/filters" from
  // "there's genuinely nothing here yet" — the latter points people at
  // My Software instead of telling them to adjust filters that aren't set.
  const isFiltered = Boolean(
    query ||
    filters.name ||
    (filters.vulnerabilityScore?.length ?? 0) > 0 ||
    (filters.openssfScore?.length ?? 0) > 0 ||
    (filters.status?.length ?? 0) > 0 ||
    (filters.environment?.length ?? 0) > 0 ||
    (filters.endpointType?.length ?? 0) > 0 ||
    filters.packageFilter ||
    filters.searchCVE ||
    (isCombined && category === 'all' && deploymentFilter !== 'all')
  )

  const emptyStateCopy = (() => {
    if (isFiltered) {
      return {
        title: `No ${getCategoryTitle().toLowerCase()} match your filters`,
        subtitle: 'Try a different search term or enabling another filter.',
      }
    }
    switch (category) {
      case 'image':
        return {
          title: 'No deployment endpoints yet',
          subtitle: 'Endpoints appear here once software in My Software is deployed and scanned. Use Start Monitoring on public repos to get started.',
        }
      case 'all':
        return {
          title: 'No releases yet',
          subtitle: 'Releases appear here once software in My Software has been scanned. Use Start Monitoring on public repos to get started.',
        }
      case 'plugin':
        return {
          title: 'No vulnerabilities found',
          subtitle: 'Add software to My Software to start monitoring its CVEs.',
        }
      default:
        return {
          title: 'No results found',
          subtitle: 'Try adjusting your search or filters.',
        }
    }
  })()

  if (loading) {
    return (
      <div className="px-6 py-6 flex-1 bg-brand-bg">
        <div className="flex-1 flex items-center justify-center py-12">
          <div className="text-center">
            <p className="mt-4 text-gray-600">Beaming up {getCategoryTitle().toLowerCase()}...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="px-6 py-6 flex-1 bg-brand-bg">
        <div className="flex-1 flex items-center justify-center py-12">
          <div className="text-center">
            <svg className="mx-auto h-12 w-12 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">Error beaming up data</h3>
            <p className="mt-1 text-sm text-gray-500">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-brand-solid text-white text-sm font-medium rounded-md hover:bg-blue-700"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="px-6 py-6 flex-1 overflow-y-auto bg-brand-bg">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 flex items-center gap-3">
            {(category === 'all' || (isCombined && category === 'image')) && !query && (
              <Inventory2Icon sx={{ fontSize: 32 }} className="text-brand-link-hover" />
            )}
            {category === 'image' && !isCombined && !query && (
              <HubIcon sx={{ fontSize: 32 }} className="text-brand-link-hover" />
            )}
            <span>
              {query
                ? `Search results for "${query}"`
                : category === 'all' || category === 'image'
                  ? `${getCategoryTitle()} For${product ? ` ${product.name}` : selectedOrg ? ` ${selectedOrg}` : ''}`
                  : getCategoryTitle()}
            </span>
          </h2>
          {isCombined && !query && (
            <p className="mt-1 max-w-3xl text-gray-600">
              {product
                ? 'See the latest published release of each component in this product, the endpoints where it is deployed, and the vulnerabilities that affect it. Group by release or by endpoint.'
                : 'Explore the software projects across your monitored organizations, including their latest published releases, deployment endpoints, and associated vulnerabilities. Group by release or endpoint to understand your vulnerability exposure.'}
            </p>
          )}
          <p className="text-sm text-gray-600 mt-1">
            {filteredData.length.toLocaleString()} {isCombined ? (category === 'all' ? 'releases' : 'endpoints') : 'results'}
            {filteredData.length > itemsPerPage && category !== 'mitigations' && (
              <span className="text-gray-400"> • Showing {startIndex + 1}-{Math.min(endIndex, filteredData.length)}</span>
            )}
          </p>
        </div>

        {category !== 'mitigations' && (
          <div className="flex items-center gap-2">
            <label htmlFor="itemsPerPage" className="text-sm text-gray-600">Per page:</label>
            <select
              id="itemsPerPage"
              value={itemsPerPage}
              onChange={e => {
                setItemsPerPage(Number(e.target.value))
                setCurrentPage(1)
              }}
              className="px-3 py-1 border border-brand-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-link"
            >
              <option value={12}>12</option>
              <option value={24}>24</option>
              <option value={48}>48</option>
              <option value={96}>96</option>
            </select>
          </div>
        )}
      </div>

      {isCombined && (
        <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-700">Group by</span>
            <div role="group" aria-label="Group by" className="inline-flex rounded-md border border-brand-border overflow-hidden bg-brand-card">
              {(['release', 'endpoint'] as const).map(group => (
                <button
                  key={group}
                  type="button"
                  aria-pressed={groupBy === group}
                  onClick={() => onGroupByChange?.(group)}
                  className={`px-4 py-1.5 text-sm font-semibold transition-colors ${
                    groupBy === group
                      ? 'bg-brand-solid text-white!'
                      : 'bg-brand-card text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {group === 'release' ? 'Release' : 'Endpoint'}
                </button>
              ))}
            </div>
          </div>

          {category === 'all' && (
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-700">Show</span>
              <div role="group" aria-label="Deployment status" className="inline-flex rounded-md border border-brand-border overflow-hidden bg-brand-card">
                {([
                  { value: 'all', label: `All (${results.length})` },
                  { value: 'deployed', label: `Deployed (${deployedReleaseCount})` },
                  { value: 'undeployed', label: `Not deployed (${undeployedReleaseCount})` },
                ] as Array<{ value: DeploymentFilter; label: string }>).map(option => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={deploymentFilter === option.value}
                    onClick={() => setDeploymentFilter(option.value)}
                    className={`px-3 py-1.5 text-sm font-semibold transition-colors ${
                      deploymentFilter === option.value
                        ? 'bg-brand-solid text-white!'
                        : 'bg-brand-card text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {category === 'mitigations' && (
        <div className="mb-4 bg-brand-card border border-brand-border rounded-lg">
          <div className="px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <label className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedMitigations.size === filteredData.length && filteredData.length > 0}
                  onChange={toggleAll}
                  disabled={filteredData.length === 0}
                  className="w-4 h-4 accent-brand-nav text-brand-nav border-brand-border rounded focus:ring-brand-nav"
                />
                <span className="ml-2 text-sm text-gray-700">Select all ({filteredData.length})</span>
              </label>
              {selectedMitigations.size > 0 && (
                <span className="text-sm text-gray-600">{selectedMitigations.size} selected</span>
              )}
            </div>
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={handleTakeAction}
                disabled={selectedMitigations.size === 0}
                className="flex items-center gap-2 px-4 py-2 bg-brand-solid text-white text-sm font-medium rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Take Action
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </button>
              {showActionMenu && (
                <div className="absolute right-0 mt-2 w-64 bg-brand-card rounded-lg shadow-xl border border-brand-border py-1 z-10">
                  <button onClick={() => handleAction('AI Auto-remediation')} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-brand-bg transition-colors text-left">
                    <span className="font-medium text-gray-900">AI Auto-remediation</span>
                  </button>
                  <button onClick={() => handleAction('Jira Issue')} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-brand-bg transition-colors text-left">
                    <span className="font-medium text-gray-900">Create Jira Issue</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {filteredData.length === 0 ? (
        <div className="text-center py-12">
          <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          <h3 className="mt-2 text-sm font-medium text-gray-900">{emptyStateCopy.title}</h3>
          <p className="mt-1 text-sm text-gray-500">{emptyStateCopy.subtitle}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* --- Synced Endpoints (category='image') --- */}
            {category === 'image' && (paginatedData as SyncedEndpoint[]).map((endpoint, index) => {
              // FIX: Calculate vulnerability counts the same way as the details page
              // Just use the total_vulnerabilities directly from the endpoint object
              const totalCritical = endpoint.total_vulnerabilities?.critical || 0
              const totalHigh = endpoint.total_vulnerabilities?.high || 0
              const totalMedium = endpoint.total_vulnerabilities?.medium || 0
              const totalLow = endpoint.total_vulnerabilities?.low || 0

              return (
                <div key={index} onClick={() => handleCardClick(endpoint)} className="border border-brand-border rounded-lg p-5 hover:border-gray-400 hover:shadow-md transition-all cursor-pointer bg-brand-card flex flex-col h-full">
                  <div className="mb-4">
                    <h3 className="text-lg font-bold text-brand-link hover:underline break-words">{endpoint.endpoint_name}</h3>
                    <p className="text-sm text-gray-500">{endpoint.endpoint_url || endpoint.endpoint_name}</p>
                  </div>
                  
                  <div className="flex items-center gap-2 mb-4">
                     <svg className="w-5 h-5 text-gray-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                       <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                     </svg>
                     <span className="text-sm font-semibold text-gray-700">Vulnerabilities:</span>
                     
                     <div className="flex gap-2 flex-wrap">
                        {totalCritical > 0 && (
                          <span className="flex items-center gap-1.5 px-2 py-0.5 bg-sev-critical-bg text-sev-critical-text rounded text-xs font-bold">
                            <span className="w-2 h-2 rounded-full bg-sev-critical-solid"></span>
                            {totalCritical} C
                          </span>
                        )}
                        {totalHigh > 0 && (
                          <span className="flex items-center gap-1.5 px-2 py-0.5 bg-sev-high-bg text-sev-high-text rounded text-xs font-bold">
                            <span className="w-2 h-2 rounded-full bg-sev-high-solid"></span>
                            {totalHigh} H
                          </span>
                        )}
                        {totalMedium > 0 && (
                          <span className="flex items-center gap-1.5 px-2 py-0.5 bg-sev-medium-bg text-sev-medium-text rounded text-xs font-bold">
                            <span className="w-2 h-2 rounded-full bg-sev-medium-solid"></span>
                            {totalMedium} M
                          </span>
                        )}
                        {totalLow > 0 && (
                          <span className="flex items-center gap-1.5 px-2 py-0.5 bg-brand-banner text-brand-link-hover rounded text-xs font-bold">
                            <span className="w-2 h-2 rounded-full bg-brand-solid"></span>
                            {totalLow} L
                          </span>
                        )}
                        {totalCritical === 0 && totalHigh === 0 && totalMedium === 0 && totalLow === 0 && (
                          <span className="flex items-center gap-1.5 px-2 py-0.5 bg-green-100 text-green-800 rounded text-xs font-bold">
                            <span className="w-2 h-2 rounded-full bg-green-600"></span>
                            0
                          </span>
                        )}
                     </div>
                  </div>

                  <div className="border-t border-brand-border my-1"></div>

                  <div className="flex items-center gap-3 mt-3">
                     <div className="flex items-center gap-2">
                       <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                       </svg>
                       <span className="text-sm font-medium text-gray-600">{endpoint.release_count} releases</span>
                     </div>
                     
                     <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(endpoint.status)}`}>
                        {endpoint.status}
                     </span>
                  </div>

                  <div className="mt-4 pt-1">
                    <p className="text-sm text-gray-500">Synced {getRelativeTime(endpoint.last_sync)}</p>
                  </div>

                  {isCombined && (endpoint.releases?.length ?? 0) > 0 && (() => {
                    const expandKey = `endpoint:${endpoint.endpoint_name}`
                    const expanded = expandedKeys.has(expandKey)
                    const deployedReleases = endpoint.releases ?? []
                    return (
                      <div className="mt-3 pt-3 border-t border-brand-border" onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => toggleExpanded(expandKey)}
                          aria-expanded={expanded}
                          className="flex items-center gap-0.5 text-xs font-semibold text-brand-link hover:text-brand-link-hover hover:underline"
                        >
                          {expanded ? 'Hide' : 'View'} {deployedReleases.length} deployed {deployedReleases.length === 1 ? 'release' : 'releases'}
                          {expanded ? <ExpandLessIcon sx={{ fontSize: 18 }} /> : <ExpandMoreIcon sx={{ fontSize: 18 }} />}
                        </button>

                        {expanded && (
                          <ul className="mt-2 divide-y divide-gray-100 border border-brand-border rounded-md bg-brand-bg">
                            {deployedReleases.map(rel => {
                              const latest = latestVersionByRelease.get(rel.release_name)
                              return (
                                <li key={`${rel.release_name}-${rel.release_version}`} className="px-3 py-2 flex items-center justify-between gap-2">
                                  <Link
                                    href={`/release/${encodeURIComponent(rel.release_name)}?version=${encodeURIComponent(rel.release_version)}`}
                                    className="text-sm font-semibold text-brand-link hover:underline break-words"
                                  >
                                    {rel.release_name}
                                    <span className="ml-1.5 text-xs font-normal text-gray-500">{rel.release_version}</span>
                                  </Link>
                                  {latest !== undefined && (
                                    <span className={`px-1.5 py-0.5 rounded text-xs font-bold flex-shrink-0 ${rel.release_version === latest ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                                      {rel.release_version === latest ? 'Latest' : 'Older version'}
                                    </span>
                                  )}
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </div>
                    )
                  })()}
                </div>
              )
            })}

            {category === 'plugin' && (paginatedData as Mitigation[]).map(vuln => (
              <div key={`${vuln.cve_id}-${vuln.package}`} className="border border-brand-border rounded-lg p-4 hover:border-gray-400 hover:shadow-md transition-all bg-brand-card">
                <div className="flex items-start justify-between mb-3">
                  <h3 className="text-base font-semibold text-brand-link">{vuln.cve_id}</h3>
                  <span className={`px-2 py-1 rounded text-xs font-bold border ${getSeverityColor(vuln.severity_rating)}`}>{vuln.severity_rating.toUpperCase()} {vuln.severity_score.toFixed(1)}</span>
                </div>
                <p className="text-sm text-gray-700 mb-3 line-clamp-2">{vuln.summary}</p>
                <div className="space-y-2 text-xs text-gray-600 mb-3">
                  <div><span className="font-medium">Package:</span> <span className="break-words">{vuln.package}</span></div>
                </div>
              </div>
            ))}

            {category === 'mitigations' && (paginatedData as Mitigation[]).map(mit => (
              <div key={`${mit.cve_id}-${mit.package}`} onClick={() => toggleMitigation(mit.cve_id)} className={`border rounded-lg p-4 transition-all bg-brand-card cursor-pointer ${selectedMitigations.has(mit.cve_id) ? 'bg-brand-banner border-blue-400 shadow-md' : 'border-brand-border hover:border-gray-400 hover:shadow-md'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={selectedMitigations.has(mit.cve_id)} onChange={(e) => { e.stopPropagation(); toggleMitigation(mit.cve_id) }} className="w-4 h-4 accent-brand-nav text-brand-nav border-brand-border rounded focus:ring-brand-nav" />
                    <h3 className="text-base font-semibold text-brand-link">{mit.cve_id}</h3>
                  </div>
                  <span className={`px-2 py-1 rounded text-xs font-bold border ${getSeverityColor(mit.severity_rating)}`}>{mit.severity_rating.toUpperCase()}</span>
                </div>
                <p className="text-sm text-gray-700 mb-3 line-clamp-2">{mit.summary}</p>
              </div>
            ))}

            {category === 'all' && (paginatedData as ImageData[]).map((result, index) => (
              <div key={index} onClick={() => handleCardClick(result)} className="border border-brand-border rounded-lg p-4 hover:border-gray-400 hover:shadow-md transition-all cursor-pointer bg-brand-card flex flex-col h-full">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex flex-col flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {!sharedOwner && <ReleaseLogo name={result.name} />}
                      <h3 className="text-base font-semibold text-brand-link hover:underline break-words">{result.name}</h3>
                      <span className="text-sm text-gray-500 font-normal">{result.version}</span>
                      {result.name && result.name.includes('/') && (
                        <a
                          href={`https://github.com/${result.name.split('/').map(encodeURIComponent).join('/')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs font-medium text-brand-link hover:text-brand-link-hover hover:underline flex-shrink-0"
                        >
                          Git Repo
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 line-clamp-2">{result.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1 mb-3 flex-wrap mt-2">
                  {result.vulnerabilities.critical > 0 && (
                    <span className="px-2 py-0.5 bg-sev-critical-solid text-white! rounded text-xs font-bold">
                      {result.vulnerabilities.critical} Critical
                    </span>
                  )}
                  {result.vulnerabilities.high > 0 && (
                    <span className="px-2 py-0.5 bg-sev-high-bg text-sev-high-text rounded text-xs font-bold">
                      {result.vulnerabilities.high} High
                    </span>
                  )}
                  {result.vulnerabilities.medium > 0 && (
                    <span className="px-2 py-0.5 bg-sev-medium-bg text-sev-medium-text rounded text-xs font-bold">
                      {result.vulnerabilities.medium} Medium
                    </span>
                  )}
                  {result.vulnerabilities.low > 0 && (
                    <span className="px-2 py-0.5 bg-sev-low-bg text-sev-low-text rounded text-xs font-bold">
                      {result.vulnerabilities.low} Low
                    </span>
                  )}
                  {result.vulnerabilities.critical === 0 && 
                   result.vulnerabilities.high === 0 && 
                   result.vulnerabilities.medium === 0 && 
                   result.vulnerabilities.low === 0 && (
                    <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded text-xs font-bold">
                      ✓ Clean
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs text-gray-600 mb-2">
                  <div className="flex flex-col">
                    <span className="text-gray-500 flex items-center gap-1">
                      <img src="/openssf-scorecard.svg" alt="" width={12} height={22} className="h-5 w-auto flex-shrink-0" />
                      OpenSSF Scorecard
                    </span>
                    <span className="font-semibold text-gray-900">
                      {result.openssfScore > 0 ? result.openssfScore.toFixed(1) : 'N/A'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-gray-500">Dependencies</span>
                    <span className="font-semibold text-gray-900">{result.dependency_count}</span>
                  </div>
                  {showDeployments && <div className="flex flex-col">
                    <span className="text-gray-500">{isCombined ? 'Deployed To' : 'Endpoints'}</span>
                    <span className="font-semibold text-gray-900">
                      {isCombined
                        ? new Set((endpointsByRelease.get(result.name) ?? []).map(d => d.endpoint.endpoint_name)).size
                        : result.syncedEndpoints}
                    </span>
                  </div>}
                </div>

                {(result.criticalCves?.length ?? 0) > 0 && (() => {
                  const top = result.criticalCves![0]
                  const more = result.criticalCves!.length - 1
                  const fix = top.fixed_in?.[0]
                  return (
                    <div className="mb-2 rounded-md border border-sev-critical-border bg-sev-critical-bg px-3 py-2" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-between gap-2">
                        <a
                          href={`https://osv.dev/vulnerability/${encodeURIComponent(top.cve_id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-semibold text-brand-link hover:underline break-words"
                        >
                          {top.cve_id}
                        </a>
                        <span className="px-2 py-0.5 bg-sev-critical-solid text-white! rounded text-xs font-bold flex-shrink-0">
                          Critical{top.severity_score != null ? ` ${top.severity_score.toFixed(1)}` : ''}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-gray-600 break-words">{top.package}</div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-600">
                        <span>{fix ? <>Fixed in <span className="font-semibold text-gray-900">{fix}</span></> : 'No fix available yet'}</span>
                        {more > 0 && (
                          <Link
                            href={`/release/${encodeURIComponent(result.name)}?version=${encodeURIComponent(result.version)}`}
                            className="font-semibold text-red-700! hover:underline flex-shrink-0"
                          >
                            +{more} more critical
                          </Link>
                        )}
                      </div>
                    </div>
                  )
                })()}

                {isCombined && (() => {
                  const deployments = [...(endpointsByRelease.get(result.name) ?? [])]
                    .sort((a, b) => a.endpoint.endpoint_name.localeCompare(b.endpoint.endpoint_name))
                  const expandKey = `release:${result.name}`
                  // Endpoint lists start open, so a toggled key means closed.
                  const expanded = !expandedKeys.has(expandKey)
                  const endpointCount = new Set(deployments.map(d => d.endpoint.endpoint_name)).size

                  if (deployments.length === 0) {
                    return (
                      <div className="mb-2 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                        <span className="px-2 py-0.5 bg-brand-bg text-gray-600 rounded text-xs font-bold">○ Not deployed</span>
                        <span className="text-xs text-gray-500">No endpoint is running this release</span>
                      </div>
                    )
                  }

                  return (
                    <div className="mb-2" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded text-xs font-bold">● Deployed</span>
                        <button
                          type="button"
                          onClick={() => toggleExpanded(expandKey)}
                          aria-expanded={expanded}
                          className="flex items-center gap-0.5 text-xs font-semibold text-brand-link hover:text-brand-link-hover hover:underline"
                        >
                          {expanded ? 'Hide' : 'View'} {endpointCount} {endpointCount === 1 ? 'endpoint' : 'endpoints'}
                          {expanded ? <ExpandLessIcon sx={{ fontSize: 18 }} /> : <ExpandMoreIcon sx={{ fontSize: 18 }} />}
                        </button>
                      </div>

                      {expanded && (
                        <ul className="mt-2 divide-y divide-gray-100 border border-brand-border rounded-md bg-brand-bg">
                          {deployments.map(({ endpoint, version }) => {
                            const isLatest = version === result.version
                            const crit = endpoint.total_vulnerabilities?.critical || 0
                            const high = endpoint.total_vulnerabilities?.high || 0
                            return (
                              <li key={`${endpoint.endpoint_name}-${version}`} className="px-3 py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <Link
                                    href={`/endpoint/${encodeURIComponent(endpoint.endpoint_name)}`}
                                    className="text-sm font-semibold text-brand-link hover:underline break-words"
                                  >
                                    {endpoint.endpoint_name}
                                  </Link>
                                  {endpoint.environment && (
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${getEnvironmentColor(endpoint.environment)}`}>
                                      {endpoint.environment}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-gray-600">
                                  <span>Running <span className="font-semibold text-gray-900">{version}</span></span>
                                  <span className={`px-1.5 py-0.5 rounded font-bold ${isLatest ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                                    {isLatest ? 'Latest' : 'Older version'}
                                  </span>
                                  {crit > 0 && <span className="px-1.5 py-0.5 bg-sev-critical-bg text-sev-critical-text rounded font-bold">{crit} C</span>}
                                  {high > 0 && <span className="px-1.5 py-0.5 bg-sev-high-bg text-sev-high-text rounded font-bold">{high} H</span>}
                                  <span className="text-gray-500">Synced {getRelativeTime(endpoint.last_sync)}</span>
                                </div>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  )
                })()}

                <div className="flex items-center justify-between text-xs text-gray-500 mt-auto pt-2 border-t border-brand-border">
                  <span>Updated {result.updated}</span>
                  {result.vulnerability_count_delta !== undefined && result.vulnerability_count_delta !== 0 && (
                    <span className={`font-medium ${result.vulnerability_count_delta > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {result.vulnerability_count_delta > 0 ? '↑' : '↓'} {Math.abs(result.vulnerability_count_delta)}
                    </span>
                  )}
                </div>

                <Link
                  href={`/release/${encodeURIComponent(result.name)}?version=${encodeURIComponent(result.version)}`}
                  onClick={e => e.stopPropagation()}
                  className="mt-3 flex items-center justify-center gap-1.5 rounded-md bg-gray-900 dark:bg-brand-inset px-3 py-2 text-sm font-semibold text-white! hover:bg-gray-800 transition-colors"
                >
                  View Details
                  <ArrowForwardIcon sx={{ fontSize: 16 }} />
                </Link>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-between border-t border-brand-border pt-4">
              <button onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage === 1} className="px-4 py-2 text-sm font-medium text-gray-700 bg-brand-card border border-brand-border rounded-md hover:bg-brand-bg disabled:opacity-50 disabled:cursor-not-allowed">Previous</button>
              <div className="flex items-center gap-1">
                {getPageNumbers().map((page, index) => (
                  typeof page === 'number' ? (
                    <button
                      key={index}
                      onClick={() => handlePageChange(page)}
                      className={`px-3 py-1 rounded-md text-sm transition-colors ${
                        page === currentPage
                          ? 'bg-brand-solid text-white font-medium'
                          : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                      }`}
                    >
                      {page}
                    </button>
                  ) : (
                    <span key={index} className="px-2 text-gray-400">
                      {page}
                    </span>
                  )
                ))}
              </div>
              <button onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage === totalPages} className="px-4 py-2 text-sm font-medium text-gray-700 bg-brand-card border border-brand-border rounded-md hover:bg-brand-bg disabled:opacity-50 disabled:cursor-not-allowed">Next</button>
            </div>
          )}
        </>
      )}
    </div>
  )
}