// Which new-CVE emails the signed-in person receives.

export interface NotificationSettings {
  enabled: boolean // about their organizations, products and collections
  monitored: boolean // about the organizations they monitor (opt-in)
}

async function request (init?: RequestInit): Promise<NotificationSettings> {
  const cfg = await (await fetch('/config')).json()
  const base = cfg.restEndpoint || 'http://localhost:3000/api/v1'
  const res = await fetch(`${base}/auth/notifications`, { credentials: 'include', ...init })
  if (!res.ok) throw new Error(init ? 'Could not save your choice' : 'Could not load your email settings')
  return res.json()
}

export const fetchNotificationSettings = () => request()

export const saveNotificationSettings = (settings: NotificationSettings) =>
  request({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) })
