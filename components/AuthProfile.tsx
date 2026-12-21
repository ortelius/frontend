'use client'

import React, { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { useRouter } from 'next/navigation'
import LoginIcon from '@mui/icons-material/Login'

interface SsoStatus {
  google: boolean
  github: boolean
}

export default function AuthProfile({ isExpanded }: { isExpanded: boolean }) {
  const { user, login, isLoading, ssoError } = useAuth()
  const { isDark } = useTheme()
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(false)
  // null while loading - render nothing for SSO buttons until we know,
  // rather than flashing buttons that then disappear.
  const [ssoStatus, setSsoStatus] = useState<SsoStatus | null>(null)

  useEffect(() => {
    let cancelled = false
    const loadStatus = async () => {
      try {
        const configRes = await fetch('/config')
        const config = await configRes.json()
        const endpoint = config.restEndpoint || 'http://localhost:3000/api/v1'
        const statusRes = await fetch(`${endpoint}/auth/status`)
        if (!statusRes.ok) throw new Error('status fetch failed')
        const status = await statusRes.json()
        if (!cancelled) {
          setSsoStatus({ google: !!status.google, github: !!status.github })
        }
      } catch {
        // Backend unreachable or route missing - fail closed, hide SSO
        // buttons rather than show ones that would 503.
        if (!cancelled) setSsoStatus({ google: false, github: false })
      }
    }
    loadStatus()
    return () => { cancelled = true }
  }, [])

  // Kicks off a redirect-based SSO flow. `provider` must match a route
  // mounted on the backend: "google" (and later "authentik", "okta" via the
  // generic OIDC route), or "github-signin" for GitHub's OAuth2 sign-in.
  const handleSsoLogin = async (provider: string) => {
    const res = await fetch('/config')
    const config = await res.json()
    const endpoint = config.restEndpoint || 'http://localhost:3000/api/v1'
    const returnTo = window.location.pathname === '/' ? '/' : window.location.pathname
    window.location.href = `${endpoint}/auth/${provider}/login?return_to=${encodeURIComponent(returnTo)}`
  }

  if (isLoading) {
    return (
      <div 
        className="p-4 flex justify-center"
        style={{ backgroundColor: isDark ? 'var(--color-brand-card)' : 'var(--color-brand-bg)' }}
      >
        <div className="w-5 h-5 border-2 border-brand-link dark:border-brand-link border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  // LOGGED IN VIEW — account actions (profile, sign out) now live in the
  // header's user menu, so the sidebar shows nothing for signed-in users.
  if (user) {
    return null
  }

  // LOGGED OUT VIEW
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(false)
    const success = await login(username, password)
    if (!success) setError(true)
  }

  if (!isExpanded) {
    return (
      <div 
        className="p-4 flex flex-col items-center gap-4 border-t border-brand-border dark:border-gray-800"
        style={{ backgroundColor: isDark ? 'var(--color-brand-card)' : 'var(--color-brand-bg)' }}
      >
        <button 
          onClick={() => router.push('/')}
          className="text-brand-link dark:text-brand-link hover:text-brand-link-hover dark:hover:text-brand-link-hover"
          title="Sign In"
        >
          <LoginIcon sx={{ fontSize: 24 }} />
        </button>
      </div>
    )
  }

  return (
    <div 
      className="p-4 border-t border-brand-border dark:border-gray-800"
      style={{ backgroundColor: isDark ? 'var(--color-brand-card)' : 'var(--color-brand-bg)' }}
    >
      {ssoError && (
        <p
          style={{ color: isDark ? '#f85149' : '#dc2626' }}
          className="text-xs font-medium text-center mb-3"
        >
          {ssoError === 'domain_not_allowed'
            ? 'That account is not part of this organization.'
            : 'Sign-in failed. Please try again.'}
        </p>
      )}

      {ssoStatus && (ssoStatus.google || ssoStatus.github) && (
        <>
          <div className="flex flex-col gap-2 mb-3">
            {ssoStatus.google && (
              <button
                type="button"
                onClick={() => handleSsoLogin('google')}
                style={{
                  backgroundColor: isDark ? 'var(--color-brand-inset)' : 'var(--color-brand-card)',
                  borderColor: isDark ? 'var(--color-brand-border)' : 'var(--color-brand-border)',
                  color: isDark ? 'var(--color-brand-text-soft)' : '#374151',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = isDark ? 'var(--color-brand-raised)' : '#f3f4f6'
                  e.currentTarget.style.color = isDark ? '#ffffff' : '#111827'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = isDark ? 'var(--color-brand-inset)' : '#ffffff'
                  e.currentTarget.style.color = isDark ? 'var(--color-brand-text-soft)' : '#374151'
                }}
                className="w-full py-2 flex items-center justify-center gap-2 border rounded text-xs font-medium transition-colors"
              >
                Sign in with Google
              </button>
            )}
            {ssoStatus.github && (
              <button
                type="button"
                onClick={() => handleSsoLogin('github-signin')}
                style={{
                  backgroundColor: isDark ? 'var(--color-brand-inset)' : 'var(--color-brand-card)',
                  borderColor: isDark ? 'var(--color-brand-border)' : 'var(--color-brand-border)',
                  color: isDark ? 'var(--color-brand-text-soft)' : '#374151',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = isDark ? 'var(--color-brand-raised)' : '#f3f4f6'
                  e.currentTarget.style.color = isDark ? '#ffffff' : '#111827'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = isDark ? 'var(--color-brand-inset)' : '#ffffff'
                  e.currentTarget.style.color = isDark ? 'var(--color-brand-text-soft)' : '#374151'
                }}
                className="w-full py-2 flex items-center justify-center gap-2 border rounded text-xs font-medium transition-colors"
              >
                Sign in with GitHub
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 mb-3">
            <div style={{ backgroundColor: isDark ? 'var(--color-brand-border)' : 'var(--color-brand-border)' }} className="flex-1 h-px" />
            <span style={{ color: isDark ? '#7d8590' : '#9ca3af' }} className="text-[10px] uppercase">or</span>
            <div style={{ backgroundColor: isDark ? 'var(--color-brand-border)' : 'var(--color-brand-border)' }} className="flex-1 h-px" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          style={{ 
            backgroundColor: isDark ? 'var(--color-brand-inset)' : 'var(--color-brand-card)',
            color: isDark ? 'var(--color-brand-text)' : '#111827'
          }}
          className="w-full px-2 py-1.5 text-xs border border-brand-border dark:border-brand-border rounded outline-none focus:border-brand-link dark:focus:border-[#58a6ff]"
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ 
            backgroundColor: isDark ? 'var(--color-brand-inset)' : 'var(--color-brand-card)',
            color: isDark ? 'var(--color-brand-text)' : '#111827'
          }}
          className="w-full px-2 py-1.5 text-xs border border-brand-border dark:border-brand-border rounded outline-none focus:border-brand-link dark:focus:border-[#58a6ff]"
          required
        />
        
        {error && <p className="text-xs text-red-600 dark:text-[#f85149] font-medium text-center">Invalid credentials</p>}

        <button 
          type="submit"
          style={{
            backgroundColor: isDark ? 'var(--color-brand-inset)' : 'var(--color-brand-card)',
            borderColor: isDark ? 'var(--color-brand-border)' : 'var(--color-brand-border)',
            color: isDark ? 'var(--color-brand-text-soft)' : '#374151',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = isDark ? 'var(--color-brand-raised)' : '#f3f4f6'
            e.currentTarget.style.color = isDark ? '#ffffff' : '#111827'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = isDark ? 'var(--color-brand-inset)' : '#ffffff'
            e.currentTarget.style.color = isDark ? 'var(--color-brand-text-soft)' : '#374151'
          }}
          className="w-full py-2 border rounded text-xs font-bold transition-colors"
        >
          Sign In
        </button>

        <div className="flex flex-col gap-2 text-center pt-1">
          <button
            type="button"
            onClick={() => router.push('/auth/signup')}
            className="text-xs text-brand-link dark:text-brand-link font-semibold hover:underline"
          >
            Create New Account
          </button>
          <button
            type="button"
            onClick={() => router.push('/auth/forgot-password')}
            className="text-[10px] text-gray-500 dark:text-[#7d8590] underline"
          >
            Forgot Password
          </button>
        </div>
      </form>
    </div>
  )
}