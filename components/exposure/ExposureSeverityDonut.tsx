'use client'

import React from 'react'
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { SeverityBucket } from '@/lib/exposure'

// Same severity colors as the rest of the app.
const SLICES = [
  { key: 'critical', name: 'Critical', color: '#dc2626' },
  { key: 'high', name: 'High', color: '#f97316' },
  { key: 'medium', name: 'Medium', color: '#eab308' },
  { key: 'low', name: 'Low', color: '#3b82f6' },
  { key: 'unknown', name: 'Unknown', color: '#9ca3af' }
] as const

export default function ExposureSeverityDonut ({ weekly }: { weekly: SeverityBucket[] }) {
  // Every newly disclosed CVE falls in exactly one weekly bucket, so the buckets add up to
  // the unique CVE count for the period.
  const totals = SLICES.map(s => ({
    ...s,
    value: weekly.reduce((sum, b) => sum + (b[s.key] ?? 0), 0)
  }))
  const data = totals.filter(t => t.value > 0)
  const total = totals.reduce((sum, t) => sum + t.value, 0)

  return (
    <section aria-label="Post-release CVEs by severity"
      className="bg-white dark:bg-brand-card rounded-xl border border-brand-border shadow-sm p-5">
      <h2 className="text-base font-bold text-brand-text mb-4">Post-release CVEs by severity</h2>
      {total === 0
        ? <p className="py-10 text-center text-sm text-brand-text-soft">No new post-release CVEs in this period.</p>
        : (
          <div className="relative" style={{ width: '100%', height: 360 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius="48%" outerRadius="80%" paddingAngle={1}
                  stroke="#1c1c1c" strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false}>
                  {data.map(d => <Cell key={d.key} fill={d.color} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }}
                  formatter={(v, n) => [`${v} CVEs (${Math.round((Number(v) / total) * 100)}%)`, n]} />
                <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ fontSize: 13 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center" style={{ top: 'calc(50% - 40px)' }}>
              <span className="text-3xl font-bold text-brand-text">{total.toLocaleString('en-US')}</span>
              <span className="text-xs text-brand-muted">unique CVEs</span>
            </div>
          </div>
          )}
      <p className="mt-3 text-xs text-brand-muted leading-relaxed">
        Unique CVEs disclosed in the reporting period that affect releases published before the disclosure,
        by highest known severity.
      </p>
    </section>
  )
}
