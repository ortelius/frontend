'use client'

// Which new-CVE emails the signed-in person receives. Membership emails are on
// unless turned off; those about monitored organizations must be asked for.

import React, { useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { fetchNotificationSettings, saveNotificationSettings, type NotificationSettings as Settings } from '@/lib/notifications'

export default function NotificationSettings ({ monitoredOnly = false }: { monitoredOnly?: boolean }) {
  const { user } = useAuth()
  const [settings, setSettings] = useState<Settings | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return
    let cancelled = false
    fetchNotificationSettings()
      .then(s => { if (!cancelled) setSettings(s) })
      .catch(e => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [user])

  if (!user || (!settings && !error)) return null

  const change = async (next: Settings) => {
    const before = settings
    setSettings(next)
    setError('')
    try {
      await saveNotificationSettings(next)
    } catch (e) {
      setSettings(before)
      setError(e instanceof Error ? e.message : 'Could not save your choice')
    }
  }

  const box = (label: string, checked: boolean, set: (on: boolean) => void) => (
    <label className="flex items-start gap-2 text-sm text-gray-700">
      <input type="checkbox" className="mt-0.5" checked={checked} onChange={e => set(e.target.checked)} />
      <span>{label}</span>
    </label>
  )

  return (
    <div id="notifications" className="space-y-2">
      {!monitoredOnly && <h2 className="text-lg font-semibold text-gray-900">Vulnerability emails</h2>}
      {settings && !monitoredOnly && box(
        'Email me about new vulnerabilities in my organizations, products and collections',
        settings.enabled, enabled => change({ ...settings, enabled })
      )}
      {settings && box(
        'Email me about new vulnerabilities in the organizations I monitor',
        settings.monitored, monitored => change({ ...settings, monitored })
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
