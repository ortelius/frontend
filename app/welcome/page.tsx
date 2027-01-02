'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'

import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import SearchIcon from '@mui/icons-material/Search'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import GitHubIcon from '@mui/icons-material/GitHub'
import AddIcon from '@mui/icons-material/Add'
import LockIcon from '@mui/icons-material/Lock'
import PublicIcon from '@mui/icons-material/Public'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import { setAllOrgVisibilityChecked } from '@/lib/Orgvisibilityfilter'
import { addPendingOrgImports } from '@/lib/pendingImports'
import { fetchFavoriteOrgs, toggleFavoriteOrgOnServer } from '@/lib/favorites'
import GitHubConnectError from '@/components/GitHubConnectError'

interface GitHubAppRepo {
  id: number
  name: string
  full_name: string
  description: string
  html_url: string
  private: boolean
  // true when the repo is on the user's scan allow-list (already onboarded)
  scanned?: boolean
  // saved mapping for the repo (shown/edited after import)
  mapping?: { gitopsEndpoint?: string }
}

// Per-repo mapping collected before import:
//  - runtimeEndpoint: name of the runtime endpoint this GitOps repo is deployed to
//    (e.g. dh-prod); this is the only value the user edits. Empty = not a GitOps repo.
//  - endpointNamespace: not shown in the UI. Kept from the saved mapping so the API
//    still receives <endpoint name>/<namespace>; falls back to DEFAULT_ENDPOINT_NAMESPACE.
interface RepoMapping {
  runtimeEndpoint: string
  endpointNamespace: string
}

const DEFAULT_ENDPOINT_NAMESPACE = 'default'

const emptyMapping: RepoMapping = { runtimeEndpoint: '', endpointNamespace: '' }

export default function WelcomePage() {
  const router = useRouter()
  const { user, refresh } = useAuth()
  const { isDark } = useTheme()

  const [repoQuery, setRepoQuery] = useState('')
  const [repoProvider, setRepoProvider] = useState<'github' | 'gitlab'>('github')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)
  const [trackingKey, setTrackingKey] = useState<string | null>(null)
  // Repos started monitoring this session (stay in the results, shown as Monitoring)
  const [monitoredKeys, setMonitoredKeys] = useState<Set<string>>(new Set())
  // Owner orgs added to the user's My Software this session, and the one in flight
  const [favoritedOwners, setFavoritedOwners] = useState<Set<string>>(new Set())
  const [favoritingOwner, setFavoritingOwner] = useState<string | null>(null)
  const [searchMsg, setSearchMsg] = useState<{ msg: string; ok: boolean } | null>(null)

  // Step-1 completion — derived fresh from the backend on every load, never
  // cached in a cookie or localStorage, so it always reflects real data.
  const [hasFavorites, setHasFavorites] = useState(false)
  // Repos already tracked when the page first loaded (not updated as you add more here)
  const [previousRepoCount, setPreviousRepoCount] = useState(0)
  // All public repos tracked across the Ortelius community, at page load
  const [totalPublicRepoCount, setTotalPublicRepoCount] = useState(0)
  // Private repos already onboarded via the GitHub App when the page first loaded
  const [previousPrivateCount, setPreviousPrivateCount] = useState(0)
  const [checkingFavorites, setCheckingFavorites] = useState(true)

  // GitHub App connect + onboard state
  const [githubConnected, setGithubConnected] = useState(false)
  const [loadingGithubStatus, setLoadingGithubStatus] = useState(true)
  const [githubRepos, setGithubRepos] = useState<GitHubAppRepo[]>([])
  const [selectedRepos, setSelectedRepos] = useState<Set<string>>(new Set())
  const [importedRepos, setImportedRepos] = useState<Set<string>>(new Set())
  // Mapping values entered for each repo (keyed by full_name), collected
  // client-side and sent along with the import request.
  const [repoMappings, setRepoMappings] = useState<Record<string, RepoMapping>>({})
  // Repo owners (= org names) added this session via either path below —
  // handed off to the org list on finish so it can show a "Waiting on
  // import..." placeholder until the backend's import cycle catches up.
  const [addedOrgNames, setAddedOrgNames] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [importMsg, setImportMsg] = useState<{ msg: string; ok: boolean } | null>(null)
  const [removingRepo, setRemovingRepo] = useState<string | null>(null)
  // Mappings as last saved on the server; Cancel restores these and Save diffs against them.
  const [savedMappings, setSavedMappings] = useState<Record<string, RepoMapping>>({})

  useEffect(() => {
    if (user === null) {
      // `refresh()` can race with cookie propagation right after an OAuth
      // redirect and briefly report "logged out" even though the session is
      // valid (seen as a one-off 401 from /auth/me while /auth/status still
      // succeeds). Re-verify before bouncing the user away from this page.
      refresh().then(fresh => {
        if (!fresh) router.push('/')
      })
    }
  }, [user, router, refresh])

  // A link such as /welcome?repo=lodash arrives with the search already run.
  useEffect(() => {
    const repo = new URLSearchParams(window.location.search).get('repo')
    if (repo) searchRepos(repo)
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const getEndpoint = async () => {
    const res = await fetch('/config')
    const cfg = await res.json()
    return cfg.restEndpoint || 'http://localhost:3000/api/v1'
  }

  const fetchGithubStatus = async () => {
    setLoadingGithubStatus(true)
    try {
      const endpoint = await getEndpoint()
      const res = await fetch(`${endpoint}/github/repos`, { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        setGithubConnected(true)
        const repos = Array.isArray(data) ? data : []
        setGithubRepos(repos)
        // Repos already onboarded (on the scan allow-list) show as Imported.
        // Only repos that are explicitly imported get scanned, so nothing is
        // pre-selected: the user picks which repos to import.
        setImportedRepos(new Set(repos.filter((r: GitHubAppRepo) => r.scanned).map((r: GitHubAppRepo) => r.full_name)))
        setPreviousPrivateCount(repos.filter((r: GitHubAppRepo) => r.private && r.scanned).length)
        setSelectedRepos(new Set())
        // Prefill the mapping editor with each repo's saved mapping.
        const saved: Record<string, RepoMapping> = {}
        repos.forEach((r: GitHubAppRepo) => {
          if (!r.mapping) return
          const ep = r.mapping.gitopsEndpoint || ''
          const slash = ep.lastIndexOf('/')
          saved[r.full_name] = {
            runtimeEndpoint: slash > 0 ? ep.slice(0, slash) : ep,
            endpointNamespace: slash > 0 ? ep.slice(slash + 1) : '',
          }
        })
        setRepoMappings(saved)
        setSavedMappings(saved)
      } else {
        setGithubConnected(false)
      }
    } catch (e) {
      console.error('Failed to check GitHub status', e)
      setGithubConnected(false)
    } finally {
      setLoadingGithubStatus(false)
    }
  }

  // Checks the backend directly for at least one monitored repo — this is the
  // source of truth for whether step 1 is complete, not a flag we set once
  // and remember client-side.
  const fetchFavoritesStatus = async (isInitialLoad = false) => {
    setCheckingFavorites(true)
    try {
      const endpoint = await getEndpoint()
      const res = await fetch(`${endpoint}/tracked-repos`, { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        const allRepos: { added_by?: string }[] = data.repos ?? []
        // /tracked-repos lists every user's public repos system-wide, so only
        // count the ones this user added.
        const mine = allRepos.filter(r => r.added_by === user?.username).length
        setHasFavorites(mine > 0)
        if (isInitialLoad) {
          setPreviousRepoCount(mine)
          setTotalPublicRepoCount(allRepos.length)
        }
      } else {
        setHasFavorites(false)
      }
    } catch (e) {
      console.error('Failed to check favorites status', e)
      setHasFavorites(false)
    } finally {
      setCheckingFavorites(false)
    }
  }

  useEffect(() => {
    if (user) {
      fetchGithubStatus()
      fetchFavoritesStatus(true)
    }
  }, [user])

  const handleConnectGithub = async () => {
    const endpoint = await getEndpoint()
    window.location.href = `${endpoint}/auth/github/login?return_to=/welcome`
  }

  const toggleRepoSelection = (fullName: string) => {
    setSelectedRepos(prev => {
      const next = new Set(prev)
      if (next.has(fullName)) next.delete(fullName)
      else next.add(fullName)
      return next
    })
  }

  const getMapping = (fullName: string): RepoMapping => repoMappings[fullName] || emptyMapping

  const updateMapping = (fullName: string, patch: Partial<RepoMapping>) => {
    setRepoMappings(prev => ({
      ...prev,
      [fullName]: { ...getMapping(fullName), ...patch },
    }))
  }

  // Normalizes a mapping into what the API stores (empty string = not set).
  // The API stores gitopsEndpoint as <endpoint name>/<namespace>.
  const mappingPayload = (m: RepoMapping) => {
    const name = m.runtimeEndpoint.trim()
    return {
      gitopsEndpoint: name ? `${name}/${m.endpointNamespace.trim() || DEFAULT_ENDPOINT_NAMESPACE}` : '',
    }
  }

  // Imported repos whose mapping was edited but not saved yet.
  const dirtyImported = githubRepos
    .map(r => r.full_name)
    .filter(fullName => importedRepos.has(fullName))
    .filter(
      fullName =>
        getMapping(fullName).runtimeEndpoint.trim() !==
        (savedMappings[fullName] || emptyMapping).runtimeEndpoint.trim()
    )
  const hasPending = selectedRepos.size > 0 || dirtyImported.length > 0

  // Save applies every pending change: imports the checked repos (POST
  // /github/onboard) and saves edited mappings of already imported repos
  // (PUT /github/mapping).
  const handleSave = async () => {
    if (!hasPending) return
    setSaving(true)
    setImportMsg(null)
    const parts: string[] = []
    let failed = false
    try {
      const endpoint = await getEndpoint()

      // 1. Import newly selected repos (adds them to the scan list).
      if (selectedRepos.size > 0) {
        const toImport = Array.from(selectedRepos)
        // Only send a mapping entry for repos where the user actually filled
        // something in — an untouched repo just imports with no mapping.
        const mappings: Record<string, { gitopsEndpoint: string | null }> = {}
        toImport.forEach(fullName => {
          const pl = mappingPayload(getMapping(fullName))
          if (pl.gitopsEndpoint) {
            mappings[fullName] = {
              gitopsEndpoint: pl.gitopsEndpoint,
            }
          }
        })

        const res = await fetch(`${endpoint}/github/onboard`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ repos: toImport, repoMappings: mappings }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok) {
          setImportedRepos(prev => new Set([...prev, ...toImport]))
          setAddedOrgNames(prev => {
            const next = new Set(prev)
            toImport.forEach(fullName => next.add(fullName.split('/')[0]))
            return next
          })
          setSavedMappings(prev => {
            const next = { ...prev }
            toImport.forEach(fullName => {
              next[fullName] = getMapping(fullName)
            })
            return next
          })
          setSelectedRepos(new Set())
          parts.push(data.message || `Imported ${toImport.length} repo(s)`)
        } else {
          failed = true
          parts.push(data.error || 'Failed to import selected repos')
        }
      }

      // 2. Save edited mappings of repos that were already imported.
      for (const fullName of dirtyImported) {
        const pl = mappingPayload(getMapping(fullName))
        const res = await fetch(`${endpoint}/github/mapping`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ repo: fullName, ...pl }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok) {
          setSavedMappings(prev => ({ ...prev, [fullName]: getMapping(fullName) }))
          parts.push(`Saved mapping for ${fullName}`)
        } else {
          failed = true
          parts.push(
            data.error ||
              (res.status === 404 ? 'Mapping updates are not supported by this backend yet' : `Failed to save mapping for ${fullName}`)
          )
        }
      }
    } catch (e) {
      failed = true
      parts.push('Network error')
    } finally {
      setSaving(false)
    }
    setImportMsg({ msg: parts.join(' · '), ok: !failed })
  }

  // Cancel discards pending changes: unchecks repos, collapses the editors and
  // restores mappings to what was last saved.
  const handleCancel = () => {
    setSelectedRepos(new Set())
    setRepoMappings(savedMappings)
    setImportMsg(null)
  }

  // Stops scanning an onboarded repo: POST /github/remove takes it off the
  // user's scan allow-list (relscanner-job only scans onboarded repos) and drops
  // its mapping. Existing releases/data are kept; the repo stays visible to the
  // GitHub App, so it can be imported again later.
  const handleRemoveRepo = async (fullName: string) => {
    if (
      !window.confirm(
        `Stop scanning ${fullName}?\n\nExisting releases and data are kept. You can import it again later.`
      )
    ) {
      return
    }
    setRemovingRepo(fullName)
    setImportMsg(null)
    try {
      const endpoint = await getEndpoint()
      const res = await fetch(`${endpoint}/github/remove`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ repos: [fullName] }),
      })
      if (res.ok) {
        setImportedRepos(prev => {
          const next = new Set(prev)
          next.delete(fullName)
          return next
        })
        setGithubRepos(prev => prev.map(r => (r.full_name === fullName ? { ...r, scanned: false } : r)))
        setRepoMappings(prev => {
          const next = { ...prev }
          delete next[fullName]
          return next
        })
        setImportMsg({ msg: `Stopped scanning ${fullName}`, ok: true })
      } else {
        const data = await res.json().catch(() => ({}))
        setImportMsg({
          msg: data.error || (res.status === 404 ? 'Remove is not supported by this backend yet' : `Failed to remove ${fullName}`),
          ok: false,
        })
      }
    } catch (e) {
      setImportMsg({ msg: 'Network error', ok: false })
    } finally {
      setRemovingRepo(null)
    }
  }

  const searchRepos = async (text: string = repoQuery) => {
    // Tidy what was typed: pasted GitHub/GitLab URLs, stray leading/trailing
    // slashes and ".git" suffixes would otherwise match nothing.
    const query = text
      .trim()
      .replace(/^https?:\/\/(www\.)?(github|gitlab)\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '')
    if (!query) return
    if (query !== repoQuery) setRepoQuery(query)
    setSearching(true)
    setSearchResults([])
    setSearchMsg(null)
    try {
      const endpoint = await getEndpoint()
      const res = await fetch(
        `${endpoint}/github/search?q=${encodeURIComponent(query)}&provider=${repoProvider}`,
        { credentials: 'include' }
      )
      if (res.ok) {
        const data = await res.json()
        const results = data.results || []
        setSearchResults(results)
        if (results.length === 0) {
          setSearchMsg({ msg: `No repositories found for "${query}".`, ok: false })
        }
      } else {
        setSearchMsg({ msg: 'Search failed — please try again.', ok: false })
      }
    } catch (e) {
      console.error('Search failed', e)
      setSearchMsg({ msg: 'Search failed — please check your connection and try again.', ok: false })
    } finally {
      setSearching(false)
    }
  }

  // Start Monitoring Repo: registers the repo for vulnerability scanning
  // (POST /tracked-repos). Does not touch the user's favorites.
  const handleStartMonitoring = async (result: any) => {
    const key = `${result.owner}/${result.name}`
    setTrackingKey(key)
    setSearchMsg(null)
    try {
      const endpoint = await getEndpoint()
      const res = await fetch(`${endpoint}/tracked-repos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          provider: result.provider,
          owner: result.owner,
          name: result.name,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setSearchMsg({ msg: `Started monitoring ${key}`, ok: true })
        setMonitoredKeys(prev => new Set(prev).add(key))
        setAddedOrgNames(prev => new Set(prev).add(result.owner))
        fetchFavoritesStatus()
      } else {
        setSearchMsg({ msg: data.error || 'Failed to start monitoring', ok: false })
      }
    } catch (e) {
      setSearchMsg({ msg: 'Network error', ok: false })
    } finally {
      setTrackingKey(null)
    }
  }

  // Add to My Software: records the repo's owner org in the user's
  // favorite_orgs list, which the My Software view reads.
  // toggleFavoriteOrg is a toggle, so only call it when the org isn't already
  // a favorite (mirrors ensureFavoriteOrg in app/profile/page.tsx).
  const handleAddToMyFavorites = async (result: any) => {
    const owner: string = result.owner
    setFavoritingOwner(owner)
    setSearchMsg(null)
    try {
      const currentFavorites = await fetchFavoriteOrgs()
      if (!currentFavorites.includes(owner)) {
        await toggleFavoriteOrgOnServer(owner)
        setSearchMsg({ msg: `${owner} has been added to My Software.`, ok: true })
      } else {
        setSearchMsg({ msg: `${owner} is already in My Software.`, ok: true })
      }
      setFavoritedOwners(prev => new Set(prev).add(owner))
    } catch (e) {
      console.error('Saving org to favorites failed', e)
      setSearchMsg({ msg: 'Failed to add to My Software', ok: false })
    } finally {
      setFavoritingOwner(null)
    }
  }

  if (!user) return null

  const pageBg = isDark ? 'bg-brand-bg' : 'bg-brand-bg'
  const cardStyle = {
    backgroundColor: isDark ? 'var(--color-brand-card)' : 'var(--color-brand-card)',
    borderColor: isDark ? 'var(--color-brand-border)' : 'var(--color-brand-border)',
  }
  const headingClass = isDark ? 'text-[#f0f6fc]' : 'text-gray-900'
  const mutedClass = isDark ? 'text-brand-muted' : 'text-gray-500'
  const textClass = isDark ? 'text-brand-text' : 'text-gray-900'
  const inputStyle = {
    backgroundColor: isDark ? 'var(--color-brand-inset)' : 'var(--color-brand-card)',
    borderColor: isDark ? 'var(--color-brand-border)' : 'var(--color-brand-border)',
    color: isDark ? 'var(--color-brand-text)' : '#111827',
  }

  const handleFinish = async () => {
    try {
      const endpoint = await getEndpoint()
      await fetch(`${endpoint}/auth/onboarding-complete`, {
        method: 'POST',
        credentials: 'include',
      })
    } catch (e) {
      console.error('Failed to mark onboarding complete', e)
    }
    if (addedOrgNames.size > 0) {
      addPendingOrgImports(Array.from(addedOrgNames))
    }
    setAllOrgVisibilityChecked()
    router.push('/')
  }

  const finishButton = (
    <button
      onClick={handleFinish}
      className="flex w-full items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-brand-solid hover:bg-brand-solid-hover text-white! text-sm font-semibold transition-colors"
    >
      Finish &amp; View Organizations
      <ArrowForwardIcon sx={{ fontSize: 16 }} />
    </button>
  )

  return (
    <div className={`flex-1 overflow-y-auto ${pageBg}`}>
      <div className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-start">
        <GitHubConnectError />

        <h1 className={`md:col-span-2 text-2xl font-bold ${headingClass}`}>
          Add a Private or Public Repository for Post-Deployment CVE Reporting
        </h1>

        {/* Private repos — connect the GitHub App, pick repos, map GitOps repos to runtime endpoints */}
        {(() => {
          const stepCircle = 'flex items-center justify-center shrink-0 w-8 h-8 rounded-full bg-brand-solid text-white! text-sm font-bold'
          const dividerClass = isDark ? 'border-brand-border' : 'border-brand-border'
          const panelClass = `rounded-lg border ${isDark ? 'border-brand-border bg-brand-inset' : 'border-brand-border bg-brand-card'}`
          const pillGreen = isDark ? 'bg-green-900/20 text-green-400 border-green-900/50' : 'bg-green-100 text-green-800 border-green-200'
          // Repos that get a mapping row: ones about to be imported, plus ones already imported.
          const mappableRepos = githubRepos.filter(
            r => selectedRepos.has(r.full_name) || importedRepos.has(r.full_name)
          )
          return (
            <div className="p-6 rounded-xl border shadow-sm" style={cardStyle}>
              <h2 className={`text-2xl font-bold ${headingClass}`}>Add Private Repositories</h2>
              <p className={`text-sm mt-1 mb-3 ${mutedClass}`}>
                Connect your private repositories to the Ortelius Digital Twin to monitor newly reported CVEs and identify affected runtime endpoints.
              </p>
              {!loadingGithubStatus && (
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 mb-4 rounded-full text-xs font-bold border ${
                  isDark ? 'bg-green-900/20 text-green-400 border-green-900/50' : 'bg-green-100 text-green-800 border-green-200'
                }`}>
                  <CheckCircleIcon sx={{ fontSize: 14 }} /> {previousPrivateCount} private {previousPrivateCount === 1 ? 'repo' : 'repos'} previously added
                </span>
              )}

              {/* GitHub connection */}
              <div className={`${panelClass} px-4 py-3 flex items-center gap-3 flex-wrap`}>
                <GitHubIcon sx={{ fontSize: 36 }} className={headingClass} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${headingClass}`}>GitHub Connection</p>
                  <p className={`text-xs ${mutedClass}`}>
                    {loadingGithubStatus
                      ? 'Checking GitHub connection…'
                      : githubConnected
                        ? 'Ortelius has access to your private repositories.'
                        : 'Install the GitHub App to connect your private repos.'}
                  </p>
                </div>
                {!loadingGithubStatus && githubConnected && (
                  <>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${pillGreen}`}>
                      <CheckCircleIcon sx={{ fontSize: 14 }} /> Connected
                    </span>
                    <a
                      href="https://github.com/settings/installations"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline ${isDark ? 'text-brand-link' : 'text-brand-link'}`}
                    >
                      Manage Access
                      <OpenInNewIcon sx={{ fontSize: 12 }} />
                    </a>
                  </>
                )}
                {!loadingGithubStatus && !githubConnected && (
                  <button
                    onClick={handleConnectGithub}
                    className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                      isDark ? 'bg-[#238636] text-white hover:bg-[#2ea043]' : 'bg-gray-900 text-white hover:bg-gray-800'
                    }`}
                  >
                    <GitHubIcon sx={{ fontSize: 18 }} />
                    Connect to Your Private Repo
                  </button>
                )}
              </div>

              {!loadingGithubStatus && githubConnected && githubRepos.length === 0 && (
                <p className={`text-sm mt-4 ${mutedClass}`}>
                  No repositories found for this installation.{' '}
                  <button
                    onClick={handleConnectGithub}
                    className="text-brand-link hover:underline inline-flex items-center gap-0.5 bg-transparent border-none cursor-pointer p-0"
                  >
                    Grant access to repos on GitHub <OpenInNewIcon sx={{ fontSize: 12 }} />
                  </button>
                </p>
              )}

              {!loadingGithubStatus && githubConnected && githubRepos.length > 0 && (
                <>
                  {/* Step 1 — select repositories */}
                  <div className={`border-t mt-5 pt-5 ${dividerClass}`}>
                    <div className="flex items-start gap-3 mb-3">
                      <span className={stepCircle}>1</span>
                      <div>
                        <h3 className={`text-lg font-bold leading-tight ${headingClass}`}>Select Repositories to Monitor</h3>
                        <p className={`text-sm ${mutedClass}`}>Choose the private repositories you want Ortelius to monitor for CVEs.</p>
                      </div>
                    </div>

                    <div className={`${panelClass} divide-y max-h-64 overflow-y-auto ${isDark ? 'divide-brand-border' : 'divide-gray-200'}`}>
                      {githubRepos.map(repo => {
                        const alreadyImported = importedRepos.has(repo.full_name)
                        return (
                          <label
                            key={repo.id}
                            className={`flex items-center gap-3 px-4 py-3 text-sm ${alreadyImported ? 'cursor-default' : 'cursor-pointer'}`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedRepos.has(repo.full_name)}
                              disabled={alreadyImported}
                              onChange={() => toggleRepoSelection(repo.full_name)}
                              className="shrink-0 w-4 h-4 accent-brand-nav"
                            />
                            {repo.private ? (
                              <LockIcon sx={{ fontSize: 18 }} className={mutedClass} />
                            ) : (
                              <PublicIcon sx={{ fontSize: 18 }} className={mutedClass} />
                            )}
                            <span className={`font-semibold truncate ${textClass}`}>{repo.full_name}</span>
                            {repo.description && (
                              <span className={`text-xs truncate hidden sm:inline ${mutedClass}`}>{repo.description}</span>
                            )}
                            {alreadyImported && (
                              <span className="ml-auto flex items-center gap-2 shrink-0">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${pillGreen}`}>
                                  <CheckCircleIcon sx={{ fontSize: 14 }} /> Already Added
                                </span>
                                <button
                                  type="button"
                                  title="Stop scanning this repo"
                                  aria-label={`Remove ${repo.full_name} from scanning`}
                                  disabled={removingRepo === repo.full_name}
                                  onClick={e => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    handleRemoveRepo(repo.full_name)
                                  }}
                                  className={`flex items-center gap-0.5 text-xs font-medium px-1.5 py-0.5 rounded transition-colors disabled:opacity-50 ${
                                    isDark ? 'text-[#f85149] hover:bg-brand-raised' : 'text-red-600 hover:bg-red-50'
                                  }`}
                                >
                                  <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                                  {removingRepo === repo.full_name ? 'Removing…' : 'Remove'}
                                </button>
                              </span>
                            )}
                          </label>
                        )
                      })}
                    </div>

                    {selectedRepos.size > 0 && (
                      <span className={`inline-block mt-3 px-3 py-1.5 rounded-md text-sm font-semibold ${
                        isDark ? 'bg-blue-900/30 text-blue-300' : 'bg-brand-banner text-brand-link-hover'
                      }`}>
                        {selectedRepos.size} {selectedRepos.size === 1 ? 'repository' : 'repositories'} selected to add
                      </span>
                    )}
                  </div>

                  {/* Step 2 — map repositories to runtime endpoints */}
                  <div className={`border-t mt-5 pt-5 ${dividerClass}`}>
                    <div className="flex items-start gap-3 mb-3">
                      <span className={stepCircle}>2</span>
                      <div>
                        <h3 className={`text-lg font-bold leading-tight ${headingClass}`}>Map Repositories to Runtime Endpoints</h3>
                        <p className={`text-sm ${mutedClass}`}>
                          For GitOps repositories, identify where the software is deployed. This allows Ortelius to locate endpoints affected by newly reported vulnerabilities.
                        </p>
                      </div>
                    </div>

                    {mappableRepos.length === 0 ? (
                      <p className={`text-sm ${mutedClass}`}>Select a repository above to map it to a runtime endpoint.</p>
                    ) : (
                      <div className={`${panelClass} divide-y max-h-72 overflow-y-auto ${isDark ? 'divide-brand-border' : 'divide-gray-200'}`}>
                        {mappableRepos.map(repo => (
                          <div key={repo.id} className="flex items-center gap-4 px-4 py-3 flex-wrap sm:flex-nowrap">
                            <div className="flex items-center gap-2 sm:w-2/5 min-w-0">
                              {repo.private ? (
                                <LockIcon sx={{ fontSize: 18 }} className={mutedClass} />
                              ) : (
                                <PublicIcon sx={{ fontSize: 18 }} className={mutedClass} />
                              )}
                              <span className={`text-sm font-semibold truncate ${textClass}`}>{repo.full_name}</span>
                            </div>
                            <div className={`flex-1 min-w-[200px] sm:border-l sm:pl-4 ${dividerClass}`}>
                              <label className={`block text-xs font-semibold mb-1 ${textClass}`}>
                                Runtime Endpoint <span className={`font-normal ${mutedClass}`}>(where it&apos;s deployed)</span>
                              </label>
                              <input
                                type="text"
                                value={getMapping(repo.full_name).runtimeEndpoint}
                                onChange={e => updateMapping(repo.full_name, { runtimeEndpoint: e.target.value })}
                                placeholder="e.g. dh-staging"
                                style={inputStyle}
                                className="w-full text-sm px-2.5 py-1.5 rounded-md border outline-none"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {dirtyImported.length > 0 && (
                      <p className={`text-xs mt-2 ${mutedClass}`}>
                        Mapping changes apply to releases scanned from now on, once you click Save.
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 mt-5 flex-wrap">
                    {hasPending && (
                      <span className={`mr-auto text-xs ${mutedClass}`}>
                        {[
                          selectedRepos.size > 0 ? `${selectedRepos.size} to import` : '',
                          dirtyImported.length > 0 ? `${dirtyImported.length} mapping change(s)` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                    <button
                      onClick={handleCancel}
                      disabled={saving || !hasPending}
                      className={`px-4 py-2 rounded-md border text-sm font-medium transition-colors disabled:opacity-50 ${
                        isDark
                          ? 'border-brand-border text-brand-text-soft hover:bg-brand-raised'
                          : 'border-brand-border text-gray-700 hover:bg-brand-bg'
                      }`}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSave}
                      disabled={saving || !hasPending}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-brand-solid hover:bg-brand-solid-hover disabled:opacity-50 text-white! text-sm font-semibold transition-colors"
                    >
                      {saving ? 'Saving…' : 'Save Selected Repositories'}
                    </button>
                  </div>

                  {importMsg && (
                    <p className={`text-sm mt-2 ${importMsg.ok ? (isDark ? 'text-green-400' : 'text-green-700') : (isDark ? 'text-red-400' : 'text-red-600')}`}>
                      {importMsg.msg}
                    </p>
                  )}
                </>
              )}

              <div className="mt-5">
                {finishButton}
              </div>
            </div>
          )
        })()}

        {/* Step 2 — repo search: the primary way to add public repos */}
        <div className="p-6 rounded-xl border shadow-sm" style={cardStyle}>
          <div className="mb-2">
            <h2 className={`text-lg font-semibold ${headingClass}`}>
              Add a Public Repo
            </h2>
          </div>
          <div className="flex items-center justify-between flex-wrap gap-3 mb-1">
            {!checkingFavorites && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                  isDark ? 'bg-blue-900/20 text-blue-300 border-blue-900/50' : 'bg-brand-banner text-brand-link-hover border-brand-border'
                }`}>
                  <CheckCircleIcon sx={{ fontSize: 14 }} /> {totalPublicRepoCount} public {totalPublicRepoCount === 1 ? 'repo' : 'repos'} under vulnerability monitoring
                </span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                  isDark ? 'bg-green-900/20 text-green-400 border-green-900/50' : 'bg-green-100 text-green-800 border-green-200'
                }`}>
                  <CheckCircleIcon sx={{ fontSize: 14 }} /> {previousRepoCount} previously added by you
                </span>
              </div>
            )}
          </div>
          <p className={`text-sm mb-4 ${mutedClass}`}>
            Add a public repository to the Ortelius Digital Twin to monitor newly reported CVEs. Repositories are shared across the Ortelius community, so the software you use may already be available. No GitHub connection or repository access is required.
          </p>

          <div className="flex gap-2 flex-wrap mb-3">
            {/* Static label — GitHub is the only provider, so this is not interactive */}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium select-none cursor-default ${
                isDark ? 'text-brand-muted' : 'text-gray-500'
              }`}
            >
              <GitHubIcon sx={{ fontSize: 16 }} />
              GitHub
            </span>
            <input
              type="text"
              value={repoQuery}
              onChange={e => setRepoQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && searchRepos()}
              placeholder="Search name or owner/repo — e.g. curl/curl"
              style={inputStyle}
              className="flex-1 min-w-[200px] text-sm px-3 py-1.5 rounded-md border outline-none"
            />
            <button
              onClick={() => searchRepos()}
              disabled={searching || !repoQuery.trim()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-brand-solid hover:bg-brand-solid-hover disabled:opacity-50 text-white! text-sm font-medium transition-colors"
            >
              <SearchIcon sx={{ fontSize: 16 }} />
              {searching ? '…' : 'Search'}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className={`rounded-md border divide-y max-h-56 overflow-y-auto mb-3 ${isDark ? 'border-brand-border divide-brand-border' : 'border-brand-border divide-gray-100'}`}>
              {searchResults.map((r, i) => (
                <div key={i} className={`flex items-center justify-between px-3 py-2 text-sm ${isDark ? 'bg-brand-card' : 'bg-brand-card'}`}>
                  <div className="min-w-0">
                    <span className={`font-semibold ${textClass}`}>{r.owner}/{r.name}</span>
                    {r.description && <p className={`text-xs truncate mt-0.5 ${mutedClass}`}>{r.description}</p>}
                  </div>
                  <div className="flex items-center gap-2 ml-3 shrink-0 flex-wrap justify-end">
                    {monitoredKeys.has(`${r.owner}/${r.name}`) ? (
                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold border ${
                        isDark ? 'bg-green-900/20 text-green-400 border-green-900/50' : 'bg-green-100 text-green-800 border-green-200'
                      }`}>
                        <CheckCircleIcon sx={{ fontSize: 14 }} /> Monitoring
                      </span>
                    ) : (
                      <button
                        onClick={() => handleStartMonitoring(r)}
                        disabled={trackingKey === `${r.owner}/${r.name}`}
                        className="px-3 py-1 rounded bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-xs font-medium transition-colors"
                      >
                        {trackingKey === `${r.owner}/${r.name}` ? '…' : 'Start Monitoring Repo'}
                      </button>
                    )}
                    <button
                      onClick={() => handleAddToMyFavorites(r)}
                      disabled={favoritingOwner === r.owner || favoritedOwners.has(r.owner)}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded border text-xs font-medium transition-colors disabled:opacity-60 ${
                        isDark
                          ? 'border-brand-border text-brand-text-soft hover:bg-brand-raised'
                          : 'border-brand-border text-gray-700 hover:bg-brand-bg'
                      }`}
                    >
                      {favoritedOwners.has(r.owner) ? (
                        <>
                          <CheckCircleIcon sx={{ fontSize: 14 }} className="text-green-600" /> In My Software
                        </>
                      ) : favoritingOwner === r.owner ? (
                        '…'
                      ) : (
                        <>
                          <AddIcon sx={{ fontSize: 14 }} /> Add to My Software
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {searchMsg && (
            <p className={`text-sm ${searchMsg.ok ? (isDark ? 'text-green-400' : 'text-green-700') : (isDark ? 'text-red-400' : 'text-red-600')}`}>
              {searchMsg.msg}
            </p>
          )}

          <div className="mt-6">
            {finishButton}
          </div>
        </div>
      </div>
    </div>
  )
}