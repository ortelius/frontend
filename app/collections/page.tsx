'use client'

// Collections: shareable lists of organizations and projects, shown with the
// same figures as My Software.
import React, { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CardMenu from '@/components/CardMenu'
import ComponentCard from '@/components/ComponentCard'
import MySoftwareBackLink from '@/components/MySoftwareBackLink'
import ExposureSummary, { DetailsLink, formatCount, pluralize } from '@/components/ExposureSummary'
import ProductMembers from '@/components/ProductMembers'
import SbomButtons from '@/components/SbomButtons'
import Sidebar from '@/components/Sidebar'
import PackageSearch from '@/components/PackageSearch'
import { collectionSubject } from '@/lib/sbomExport'
import { useHideSidebarToggle } from '@/context/SidebarContext'
import {
  addCollectionItem, createCollection, deleteCollection, fetchCollection, fetchCollectionMembers,
  fetchCollections, removeCollectionItem, setCollectionMember, updateCollection,
  type Collection, type CollectionSummary, type ItemKind
} from '@/lib/collections'
import { GET_ORG_AGGREGATED_RELEASES, graphqlQuery } from '@/lib/graphql'
import { searchReleases, type ReleaseCandidate } from '@/lib/products'
import { canAdminister, canContribute, roleLabel } from '@/lib/roles'
import type { GetOrgAggregatedReleasesResponse, OrgAggregatedRelease } from '@/lib/types'
import { useWaitCursor } from '@/context/WaitCursorContext'

const CARD = 'rounded-xl border border-brand-border bg-brand-card p-4'
const INPUT = 'rounded-md border border-brand-border bg-brand-card px-3 py-1.5 text-sm text-brand-text'
const BUTTON = 'px-3 py-1.5 rounded-md border border-brand-border bg-brand-card text-sm font-semibold text-brand-text-soft hover:bg-brand-raised disabled:opacity-60 disabled:cursor-default'
const PRIMARY = 'px-4 py-2 rounded-md bg-brand-nav text-sm font-semibold text-white! hover:opacity-90 disabled:opacity-50 disabled:cursor-default'
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(360px,100%),1fr))] gap-5'

const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed'
const counts = (c: CollectionSummary) =>
  `${formatCount(c.org_count)} ${pluralize(c.org_count, 'organization', 'organizations')} · ` +
  `${formatCount(c.project_count)} ${pluralize(c.project_count, 'project', 'projects')}`

function ErrorText ({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-4 rounded-lg text-sm">{children}</p>
}

function NameForm ({ initial, submit, busy, onSubmit, onCancel }: {
  initial: { name: string, description: string }
  submit: string
  busy: boolean
  onSubmit: (name: string, description: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial.name)
  const [description, setDescription] = useState(initial.description)
  return (
    <form
      onSubmit={e => { e.preventDefault(); onSubmit(name, description) }}
      onKeyDown={e => { if (e.key === 'Escape') onCancel() }}
      className={`${CARD} flex max-w-3xl flex-col gap-2`}
    >
      <input className={INPUT} value={name} onChange={e => setName(e.target.value)} aria-label="Collection name" placeholder="Collection name" required autoFocus />
      <textarea className={INPUT} value={description} onChange={e => setDescription(e.target.value)} aria-label="Description" placeholder="Description (optional)" rows={2} />
      <div className="flex gap-2">
        <button type="submit" className={PRIMARY} disabled={busy || name.trim() === ''}>{submit}</button>
        <button type="button" className={BUTTON} onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  )
}

function CollectionList () {
  const router = useRouter()
  const [list, setList] = useState<CollectionSummary[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useWaitCursor(!list && !error)

  useEffect(() => {
    fetchCollections().then(setList).catch(e => setError(message(e)))
  }, [])

  const create = async (name: string, description: string) => {
    setBusy(true)
    setError(null)
    try {
      const c = await createCollection(name, description)
      router.push(`/collections?id=${encodeURIComponent(c.key)}`)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="collections-title" className="space-y-4">
      <MySoftwareBackLink />
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-64">
          <h1 id="collections-title" className="text-2xl font-bold text-brand-text">Collections</h1>
          <p className="mt-1 text-sm text-brand-muted">Group organizations and projects, and share the group with others.</p>
        </div>
        <button type="button" className={PRIMARY} onClick={() => setCreating(true)}>Add Collection</button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      {creating && <NameForm initial={{ name: '', description: '' }} submit="Create Collection" busy={busy} onSubmit={(n, d) => { void create(n, d) }} onCancel={() => setCreating(false)} />}
      {!list && !error && <p role="status" className="text-sm text-brand-muted">Beaming up collections…</p>}
      {list?.length === 0 && !creating && <p className={`${CARD} text-sm text-brand-muted`}>No collections yet. Collections you create or are invited to appear here.</p>}
      <ul className={GRID}>
        {list?.map(c => (
          <li key={c.key} className={`${CARD} relative hover:shadow-md focus-within:ring-2 focus-within:ring-brand-link`}>
            <h2 className="text-lg font-semibold text-brand-text break-words">
              <Link href={`/collections?id=${encodeURIComponent(c.key)}`} className="after:absolute after:inset-0">{c.name}</Link>
            </h2>
            <p className="text-sm text-brand-muted">{counts(c)}{c.role && ` · Your role: ${roleLabel(c.role)}`}</p>
            <p className="mt-2 text-sm text-brand-muted line-clamp-2">{c.description || 'No description provided.'}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A whole organization, with the figures its My Software card shows. */
function OrgEntry ({ name, data, loading, onRemove }: {
  name: string
  data?: OrgAggregatedRelease
  loading: boolean
  onRemove?: () => void
}) {
  const href = `/organization?org=${encodeURIComponent(name)}&all=1`
  const waiting = data?.pending_scan === true
  return (
    <li className="flex flex-col rounded-xl border border-brand-border bg-brand-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-2 pb-4">
        <div className="min-w-0">
          <h3 className="font-semibold text-brand-text text-lg break-words">{name}</h3>
          <p className="text-sm text-brand-muted">
            {data && !waiting ? `${formatCount(data.total_releases)} tracked ${pluralize(data.total_releases, 'release', 'releases')}` : 'Organization'}
          </p>
        </div>
        {onRemove && <CardMenu label={`Actions for ${name}`} items={[{ label: 'Remove from collection', onSelect: onRemove }]} />}
      </div>
      {data && !waiting
        ? <ExposureSummary data={data} linkLabel="View Organization Details" exposureHref={href} />
        : (
          <>
            <DetailsLink href={href} label="View Organization Details" />
            <p role="status" className="border-t border-brand-border pt-4 text-sm text-brand-muted">
              {loading ? 'Beaming up vulnerabilities…' : 'Awaiting first scan'}
            </p>
          </>
          )}
    </li>
  )
}

/** Search boxes for adding an organization or a single project. */
function AddEntries ({ collection, orgNames, loading, busy, onAdd }: {
  collection: Collection
  orgNames: string[]
  loading: boolean // the organization names are still being fetched
  busy: boolean
  onAdd: (kind: ItemKind, name: string) => void
}) {
  const [org, setOrg] = useState('')
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<ReleaseCandidate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const orgs = new Set(collection.orgs)
  const projects = new Set(collection.projects.map(p => p.name))

  const find = (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    searchReleases(search).then(setResults).catch(e => setError(message(e)))
  }

  return (
    <section className={`${CARD} space-y-4`}>
      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-brand-text">Add a whole organization</h2>
        <p className="text-sm text-brand-muted">Its new projects join the collection automatically.</p>
        <form onSubmit={e => { e.preventDefault(); onAdd('org', org); setOrg('') }} className="flex gap-2">
          <input className={`${INPUT} flex-1`} value={org} onChange={e => setOrg(e.target.value)} list="collection-orgs" placeholder={loading ? 'Loading organization names…' : 'Organization name'} aria-label="Organization name" />
          <datalist id="collection-orgs">{orgNames.filter(n => !orgs.has(n)).map(n => <option key={n} value={n} />)}</datalist>
          <button type="submit" className={BUTTON} disabled={busy || org.trim() === ''}>Add</button>
        </form>
      </div>
      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-brand-text">Add a single project</h2>
        <p className="text-sm text-brand-muted">For projects managed outside those organizations. Each is followed at its latest version.</p>
        <form onSubmit={find} className="flex gap-2">
          <input className={`${INPUT} flex-1`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by organization or project" aria-label="Search projects" />
          <button type="submit" className={BUTTON}>Search</button>
        </form>
        {error && <ErrorText>{error}</ErrorText>}
        {results?.length === 0 && <p className="text-sm text-brand-muted">No matching projects.</p>}
        {results?.length === 50 && <p className="text-sm text-brand-muted">Showing the first 50 matches. Refine the search to see others.</p>}
        <ul className="divide-y divide-brand-border">
          {results?.map(r => (
            <li key={r.name} className="flex items-center gap-3 py-2">
              <span className="flex-1 text-sm text-brand-text break-words">{r.name}</span>
              <button type="button" className={`${BUTTON} w-20`} disabled={busy || projects.has(r.name)} onClick={() => onAdd('project', r.name)}>
                {projects.has(r.name) ? 'Added' : 'Add'}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function CollectionDetail ({ id, filter }: { id: string, filter: string }) {
  const router = useRouter()
  const [collection, setCollection] = useState<Collection | null>(null)
  const [orgData, setOrgData] = useState<OrgAggregatedRelease[] | null>(null)
  const [editing, setEditing] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useWaitCursor(!collection && !error)

  useEffect(() => {
    fetchCollection(id).then(setCollection).catch(e => setError(message(e)))
    graphqlQuery<GetOrgAggregatedReleasesResponse>(GET_ORG_AGGREGATED_RELEASES, { severity: 'NONE' })
      .then(r => setOrgData(r.orgAggregatedReleases))
      .catch(e => { setError(message(e)); setOrgData([]) })
  }, [id])

  const run = async (action: () => Promise<Collection>) => {
    setBusy(true)
    setError(null)
    try {
      setCollection(await action())
      setEditing(false)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!collection || !window.confirm(`Delete the collection "${collection.name}"? It is removed for everyone it is shared with and cannot be undone.`)) return
    try {
      await deleteCollection(id)
      router.push('/collections')
    } catch (e) {
      setError(message(e))
    }
  }

  const editable = canContribute(collection?.role)
  // The side bar's name filter narrows what is listed, not what is exported.
  const matches = (name: string) => name.toLowerCase().includes(filter.trim().toLowerCase())
  const orgs = collection?.orgs.filter(matches) ?? []
  const projects = collection?.projects.filter(p => matches(p.name)) ?? []
  const removeEntry = (kind: ItemKind, name: string) => { void run(() => removeCollectionItem(id, kind, name)) }

  return (
    <>
      <Link href="/collections" className="flex items-center gap-1 text-sm font-medium text-brand-link hover:text-brand-link-hover">
        <ArrowBackIcon sx={{ fontSize: 16 }} />
        Collections
      </Link>
      {error && <ErrorText>{error}</ErrorText>}
      {!collection && !error && <p role="status" className="text-sm text-brand-muted">Beaming up collection…</p>}

      {collection && (
        <>
          <header className="flex flex-wrap items-start gap-3">
            <div className="flex-1 min-w-64">
              <h1 className="text-2xl font-bold text-brand-text break-words">{collection.name}</h1>
              <p className="text-sm text-brand-text-soft whitespace-pre-line">{collection.description || 'No description provided.'}</p>
              <p className="text-sm text-brand-muted">{counts(collection)}{collection.role && ` · Your role: ${roleLabel(collection.role)}`}</p>
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <SbomButtons
                label="Federated Collection SBOM" subject={() => collectionSubject(collection)}
                disabled={collection.orgs.length === 0 && collection.projects.length === 0} onError={setError}
              />
              <button type="button" className={PRIMARY} aria-expanded={sharing} onClick={() => setSharing(!sharing)}>Share</button>
              {editable && <button type="button" className={PRIMARY} onClick={() => setEditing(true)}>Edit</button>}
              {canAdminister(collection.role) && <button type="button" className={PRIMARY} onClick={() => { void remove() }}>Delete</button>}
            </div>
          </header>

          {editing && <NameForm initial={collection} submit="Save" busy={busy} onSubmit={(n, d) => { void run(() => updateCollection(id, n, d)) }} onCancel={() => setEditing(false)} />}

          {sharing && (
            <section className={CARD}>
              <h2 className="pb-2 text-lg font-semibold text-brand-text">Who has access</h2>
              <ProductMembers
                productKey={id} role={collection.role} noun="collection"
                load={fetchCollectionMembers} save={setCollectionMember}
                onLeave={() => router.push('/collections')}
              />
            </section>
          )}

          {collection.hidden_count > 0 && (
            <p className={`${CARD} text-sm text-brand-muted`}>
              {formatCount(collection.hidden_count)} {pluralize(collection.hidden_count, 'entry is', 'entries are')} not shown because you do not have access to the software.
            </p>
          )}

          {collection.orgs.length === 0 && collection.projects.length === 0 && collection.hidden_count === 0 &&
            <p className="text-sm text-brand-muted">This collection is empty.{editable && ' Add organizations or projects below.'}</p>}

          {filter.trim() !== '' && orgs.length === 0 && projects.length === 0 &&
            <p className="text-sm text-brand-muted">Nothing in this collection matches “{filter.trim()}”.</p>}

          {orgs.length > 0 && (
            <>
              <h2 className="text-xl font-bold text-brand-text">Organizations</h2>
              <ul className={GRID}>
                {orgs.map(name => (
                  <OrgEntry
                    key={name} name={name} loading={!orgData} data={orgData?.find(o => o.org_name === name)}
                    onRemove={editable ? () => removeEntry('org', name) : undefined}
                  />
                ))}
              </ul>
            </>
          )}

          {projects.length > 0 && (
            <>
              <h2 className="text-xl font-bold text-brand-text">Individual Projects</h2>
              <ul className={GRID}>
                {projects.map(p => (
                  <ComponentCard key={p.name} release={p} reportScope={`org=${encodeURIComponent(p.org ?? p.name.split('/')[0])}&all=1`} linkLabel="Project CVE Metrics" />
                ))}
              </ul>
              {editable && (
                <ul className="flex flex-wrap gap-2" aria-label="Remove individual projects">
                  {projects.map(p => (
                    <li key={p.name}>
                      <button type="button" className={BUTTON} disabled={busy} onClick={() => removeEntry('project', p.name)}>Remove {p.name}</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {editable && <AddEntries collection={collection} orgNames={orgData?.map(o => o.org_name).sort((a, b) => a.localeCompare(b)) ?? []} loading={!orgData} busy={busy} onAdd={(kind, name) => { void run(() => addCollectionItem(id, kind, name)) }} />}
        </>
      )}
    </>
  )
}

function CollectionsContent () {
  const id = useSearchParams().get('id')
  // Only a single collection has a side bar.
  useHideSidebarToggle(!id)
  const [filters, setFilters] = useState({ vulnerabilityScore: [] as string[], openssfScore: [] as string[], name: '' })
  useEffect(() => { setFilters(f => ({ ...f, name: '' })) }, [id])

  return (
    <>
      {id && (
        <Sidebar
          filters={filters} setFilters={setFilters} selectedCategory="collection"
          packageSearch={{ label: 'Find this package running across my published releases', href: `/collections?id=${encodeURIComponent(id)}` }}
        />
      )}
      <main className="flex-1 overflow-y-auto bg-brand-bg w-full">
        <div className="max-w-7xl mx-auto px-6 py-6 space-y-4">
          {id && <PackageSearch key={`search-${id}`} scope="published" collection={id} clearHref={`/collections?id=${encodeURIComponent(id)}`} />}
          {id ? <CollectionDetail key={id} id={id} filter={filters.name} /> : <CollectionList />}
        </div>
      </main>
    </>
  )
}

export default function Page () {
  return (
    <Suspense fallback={<div className="p-6 text-gray-600">Beaming up collections...</div>}>
      <CollectionsContent />
    </Suspense>
  )
}
