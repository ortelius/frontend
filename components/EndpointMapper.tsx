'use client'

// Entry fields for where the selected components are deployed.

import React, { useState } from 'react'
import DeploymentHistory from '@/components/DeploymentHistory'
import type { ComponentDeployment } from '@/lib/products'

const INPUT = 'w-full rounded-md border border-brand-border bg-brand-card px-3 py-1.5 text-sm text-brand-text'
const LABEL = 'block text-xs font-semibold mb-1 text-brand-text'

export default function EndpointMapper ({ names, deployments, busy, error, onSave, onRemove, onCancel }: {
  names: string[] // selected components
  deployments: ComponentDeployment[] | null // null while loading
  busy: boolean
  onRemove: (deployment: ComponentDeployment) => void
  error: string | null
  onSave: (endpoints: { name: string, endpoint: string }[], replace: boolean) => void
  onCancel: () => void
}) {
  const [shared, setShared] = useState('')
  const [replace, setReplace] = useState(false)
  const [own, setOwn] = useState<Record<string, string>>({})
  // A component's own entry wins over the shared one.
  const value = (name: string) => own[name] ?? shared
  const filled = names.map(name => ({ name, endpoint: value(name).trim() })).filter(m => m.endpoint)

  return (
    <form
      className="rounded-xl border border-brand-border bg-brand-card p-4 space-y-3"
      onSubmit={e => {
        e.preventDefault()
        if (replace && !window.confirm('Replace the current endpoints of these components with the ones entered? Every endpoint with an active Delete button that you did not enter is removed. The history is kept.')) return
        onSave(filled, replace)
      }}
      onKeyDown={e => { if (e.key === 'Escape') onCancel() }}
    >
      <div>
        <h2 className="text-lg font-semibold text-brand-text">Map Repositories to Runtime Endpoints</h2>
        <p className="text-sm text-brand-muted">
          Specify the endpoints where this software is deployed using the format &lt;endpoint name&gt;/&lt;namespace&gt;. Ortelius maps the selected software version to these endpoints, providing visibility into which deployments are affected by newly disclosed vulnerabilities, without connecting to or scanning the endpoints. Separate multiple endpoints with commas.
        </p>
      </div>

      <fieldset className="space-y-1 text-sm text-brand-text">
        <legend className={LABEL}>When saving</legend>
        {([
          [false, 'Add', 'keep the current endpoints and add the ones entered'],
          [true, 'Replace', 'use only the ones entered']
        ] as const).map(([value, label, help]) => (
          <label key={label} className="flex items-center gap-2">
            <input type="radio" name="endpoint-mode" checked={replace === value} onChange={() => setReplace(value)} />
            <span><strong>{label}</strong>: {help}</span>
          </label>
        ))}
        <p className="text-brand-muted">
          Each current endpoint below has its own <strong>Delete</strong> button. It is greyed out, and Replace leaves the endpoint in place, unless your organization owns the endpoint or you added it here.
        </p>
      </fieldset>

      {names.length > 1 && (
        <label className="block max-w-md">
          <span className={LABEL}>Same endpoint for all selected</span>
          <input className={INPUT} value={shared} placeholder="e.g. dh-staging" autoFocus onChange={e => { setShared(e.target.value); setOwn({}) }} />
        </label>
      )}

      <ul className="divide-y divide-brand-border rounded-lg border border-brand-border max-h-80 overflow-y-auto">
        {names.map(name => (
          <li key={name} className="flex flex-wrap sm:flex-nowrap items-start gap-4 px-4 py-3">
            <div className="sm:w-1/2 min-w-0">
              <span className="text-sm font-semibold text-brand-text break-words">{name}</span>
              {deployments
                ? <DeploymentHistory deployments={deployments.filter(d => d.name === name)} busy={busy} onRemove={onRemove} />
                : <p role="status" className="mt-2 text-sm text-brand-muted">Beaming up endpoints…</p>}
            </div>
            <label className="flex-1 min-w-[200px] sm:border-l sm:border-brand-border sm:pl-4">
              <span className={LABEL}>Runtime Endpoint <span className="font-normal text-brand-muted">(where it&apos;s deployed)</span></span>
              <input className={INPUT} value={value(name)} placeholder="e.g. dh-staging" autoFocus={names.length === 1} onChange={e => setOwn(prev => ({ ...prev, [name]: e.target.value }))} />
            </label>
          </li>
        ))}
      </ul>

      {error && <p role="alert" className="bg-sev-critical-bg text-sev-critical-text p-3 rounded-lg text-sm">{error}</p>}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="px-4 py-2 rounded-md border border-brand-border text-sm font-semibold text-brand-text-soft hover:bg-brand-raised disabled:opacity-60">
          Cancel
        </button>
        <button type="submit" disabled={busy || filled.length === 0} className="px-4 py-2 rounded-md bg-brand-nav text-sm font-semibold text-white! hover:opacity-90 disabled:opacity-50 disabled:cursor-default">
          {busy ? 'Saving…' : replace ? 'Replace' : 'Add'}
        </button>
      </div>
    </form>
  )
}
