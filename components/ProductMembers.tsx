'use client'

// Who a product or collection is shared with, and their roles.
import React, { useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { fetchProductMembers, setProductMember, type ProductMember } from '@/lib/products'
import { canAdminister, roleLabel, roleValue, ROLES } from '@/lib/roles'
import { useWaitCursor } from '@/context/WaitCursorContext'

const INPUT = 'rounded-md border border-brand-border bg-brand-card px-3 py-1.5 text-sm text-brand-text'
const BUTTON = 'px-3 py-1.5 rounded-md border border-brand-border bg-brand-card text-sm font-semibold text-brand-text-soft hover:bg-brand-raised disabled:opacity-60 disabled:cursor-default'

export default function ProductMembers ({ productKey, role, onLeave, noun = 'product', load = fetchProductMembers, save = setProductMember }: {
  productKey: string // key of the product or collection
  noun?: string
  load?: typeof fetchProductMembers
  save?: typeof setProductMember
  role?: string // the signed-in user's role
  onLeave: () => void
}) {
  const { user } = useAuth()
  const [members, setMembers] = useState<ProductMember[] | null>(null)
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('viewer')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  useWaitCursor(!members && !error)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Request failed')

  useEffect(() => {
    load(productKey).then(setMembers).catch(fail)
  }, [productKey, load])

  // My own role, which changes if I demote myself.
  const mine = members?.find(m => m.username === user?.username)?.role ?? role
  const manage = canAdminister(mine)

  const change = async (name: string, newRole: string, inviteEmail?: string) => {
    setBusy(true)
    setError(null)
    setNotice('')
    // Only a change to someone already listed, not an invitation or removal.
    const changed = newRole !== '' && members?.some(m => m.username === name)
    try {
      const list = await save(productKey, name, newRole, inviteEmail)
      if (newRole === '' && name === user?.username) onLeave()
      else setMembers(list)
      if (changed) setNotice(`Role updated: ${name} now has the ${roleLabel(newRole)} role.`)
      return true
    } catch (e) {
      fail(e)
      return false
    } finally {
      setBusy(false)
    }
  }

  const invite = async (event: React.FormEvent) => {
    event.preventDefault()
    const name = username.trim()
    if (await change(name, inviteRole, email.trim() || undefined)) {
      setNotice(`Shared with ${name}.`)
      setUsername('')
      setEmail('')
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-3 rounded-lg text-sm">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-green-600/40 bg-green-600/10 p-3 text-sm text-brand-text">✅ {notice}</p>}
      {!members && !error && <p role="status" className="text-sm text-brand-muted">Beaming up members…</p>}

      <ul className="divide-y divide-brand-border">
        {members?.map(m => {
          const self = m.username === user?.username
          return (
            <li key={m.username} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="flex-1 min-w-40 font-medium text-brand-text break-words">
                {m.username}
                {m.creator && <span className="ml-2 text-xs font-normal text-brand-muted">created this {noun}</span>}
              </span>
              {manage && !m.creator && !self
                ? (
                  <select className={INPUT} value={roleValue(m.role)} disabled={busy} aria-label={`Role of ${m.username}`} onChange={e => { void change(m.username, e.target.value) }}>
                    {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  )
                : <span className="text-brand-text-soft">{roleLabel(m.role)}</span>}
              {!m.creator && (manage || self) && (
                <button
                  type="button" className={BUTTON} disabled={busy}
                  onClick={() => { if (window.confirm(self ? `Leave this ${noun}?` : `Remove ${m.username} from this ${noun}?`)) void change(m.username, '') }}
                >
                  {self ? 'Leave' : 'Remove'}
                </button>
              )}
            </li>
          )
        })}
      </ul>

      {manage && (
        <form onSubmit={invite} className="flex flex-wrap items-end gap-3 border-t border-brand-border pt-3">
          <label className="text-xs font-semibold text-brand-muted">
            Username
            <input className={`${INPUT} mt-1 block`} value={username} onChange={e => setUsername(e.target.value)} required autoComplete="off" />
          </label>
          <label className="text-xs font-semibold text-brand-muted">
            Email (new people only)
            <input type="email" className={`${INPUT} mt-1 block`} value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" />
          </label>
          <label className="text-xs font-semibold text-brand-muted">
            Role
            <select className={`${INPUT} mt-1 block`} value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
              {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded-md bg-brand-nav px-4 py-2 text-sm font-semibold text-white! hover:opacity-90 disabled:opacity-50" disabled={busy || username.trim() === ''}>
            Invite
          </button>
          <p className="w-full text-xs text-brand-muted">
            For someone who has not signed up, choose a username for them and add their email. They get an invitation to set a password.
          </p>
        </form>
      )}
    </div>
  )
}
