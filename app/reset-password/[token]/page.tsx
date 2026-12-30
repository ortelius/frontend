'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'

export default function ResetPasswordPage() {
  const token = decodeURIComponent(useParams().token as string)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [username, setUsername] = useState('') // set once the password is changed
  const [errorMsg, setErrorMsg] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) {
      setErrorMsg('Passwords do not match')
      return
    }
    setSubmitting(true)
    setErrorMsg('')
    try {
      const config = await (await fetch('/config')).json()
      const res = await fetch(`${config.restEndpoint}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const data = await res.json()
      if (res.ok) setUsername(data.username)
      else setErrorMsg(data.error || 'Could not change the password')
    } catch {
      setErrorMsg('Could not reach the server. Please try again.')
    }
    setSubmitting(false)
  }

  return (
    <div className="min-h-screen flex items-start justify-center px-4 pt-16 bg-brand-bg">
      <div className="max-w-md w-full p-8 rounded-xl border border-brand-border bg-brand-card shadow-sm text-brand-text">
        <h1 className="text-2xl font-bold mb-2">Set a new password</h1>
        {username ? (
          <p className="text-sm text-brand-muted">
            Your password has been changed. Sign in as <strong>{username}</strong>.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input type="password" required minLength={8} aria-label="New password" placeholder="New password (8+ characters)"
              value={password} onChange={e => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-brand-border bg-brand-card rounded-md outline-none" />
            <input type="password" required minLength={8} aria-label="Confirm new password" placeholder="Confirm new password"
              value={confirm} onChange={e => setConfirm(e.target.value)}
              className="w-full px-3 py-2 border border-brand-border bg-brand-card rounded-md outline-none" />
            {errorMsg && <p className="text-sm text-red-600">{errorMsg}</p>}
            <button type="submit" disabled={submitting}
              className="w-full py-2.5 px-4 bg-brand-solid text-white! font-medium rounded-md disabled:opacity-50">
              {submitting ? 'Saving…' : 'Change password'}
            </button>
          </form>
        )}
        <Link href="/" className="inline-block mt-4 text-sm text-brand-link hover:underline">
          {username ? 'Sign in' : 'Back to sign in'}
        </Link>
      </div>
    </div>
  )
}
