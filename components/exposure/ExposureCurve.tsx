'use client'

import React from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { CurveSeries } from '@/lib/exposure'

// Ages shown on the x axis.
const SHOWN_DAYS = [0, 7, 30, 60, 90, 180, 365]

const label = (d: number) => (d === 0 ? 'Publish' : `${d} days`)

interface Row { days: number, name: string, pct: number | null, atRisk: number, impacted: number }

export default function ExposureCurve ({ curve }: { curve: CurveSeries[] }) {
  const all = curve.find(c => c.severity === 'ALL')
  const rows: Row[] = SHOWN_DAYS.map(d => {
    const p = all?.points.find(x => x.days === d)
    return { days: d, name: label(d), pct: p?.pct ?? null, atRisk: p?.at_risk ?? 0, impacted: p?.impacted ?? 0 }
  })
  const hasData = rows.some(r => r.pct != null && r.days > 0)

  return (
    <section aria-label="Percentage of releases impacted by newly disclosed CVEs"
      className="bg-white dark:bg-brand-card rounded-xl border border-brand-border shadow-sm p-5">
      <h2 className="text-base font-bold text-brand-text mb-4">Percentage of releases impacted by newly disclosed CVEs</h2>
      {hasData
        ? (
          <div style={{ width: '100%', height: 360 }}>
            <ResponsiveContainer>
              <LineChart data={rows} margin={{ top: 8, right: 24, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-brand-border" opacity={0.5} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 12, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={48} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                  formatter={(v) => [`${v}%`, 'Releases impacted']}
                  labelFormatter={(l) => `${l} after publication`}
                />
                <Line type="linear" dataKey="pct" stroke="#2563eb" strokeWidth={2} dot={{ r: 4, fill: '#1e40af', stroke: '#2563eb' }}
                  activeDot={{ r: 6 }} connectNulls={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          )
        : (
          <p className="py-10 text-center text-sm text-brand-text-soft">
            Not enough data for this period. The curve follows releases published in the reporting period and
            needs at least 10 of them observed at each age. Choose a longer reporting period.
          </p>
          )}
      <p className="mt-3 text-xs text-brand-muted leading-relaxed">
        Estimated share of releases hit by at least one CVE disclosed after publication, by age since publication.
        Releases not yet observed for a full interval are not counted as unaffected. Based on releases published
        in the reporting period.
      </p>
    </section>
  )
}
