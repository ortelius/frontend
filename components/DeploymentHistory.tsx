// One component's endpoints: where it runs now, then where it ran before.

import React from 'react'
import type { ComponentDeployment } from '@/lib/products'

const day = (stamp: string) => stamp ? new Date(stamp).toLocaleDateString() : ''

export default function DeploymentHistory ({ deployments, busy, onRemove }: {
  deployments: ComponentDeployment[]
  busy: boolean
  onRemove: (deployment: ComponentDeployment) => void
}) {
  const current = deployments.filter(d => !d.ended_at)
  const past = deployments.filter(d => d.ended_at)

  return (
    <div className="mt-2 space-y-2 text-sm">
      {current.length === 0 && <p className="text-brand-muted">Not on any endpoint.</p>}
      {current.length > 0 && (
        <ul className="space-y-1">
          {current.map(d => (
            <li key={d.endpoint} className="flex items-center gap-2">
              <span className="text-brand-text break-all"><strong>{d.endpoint}</strong> · {d.version} · since {day(d.since)}</span>
              {d.removable && (
                <button
                  type="button" disabled={busy} onClick={() => onRemove(d)} aria-label={`Remove ${d.name} from ${d.endpoint}`} title="Remove from this endpoint"
                  className="rounded px-1.5 font-bold text-red-700 hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details>
          <summary className="cursor-pointer text-brand-link">History ({past.length})</summary>
          <ul className="mt-1 space-y-1 text-brand-muted">
            {past.map(d => (
              <li key={`${d.endpoint} ${d.ended_at}`} className="break-all">
                {d.endpoint} · {d.version} · {day(d.since)} to {day(d.ended_at!)} · removed by {d.ended_by}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
