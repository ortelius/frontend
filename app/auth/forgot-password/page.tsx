'use client'

import React, { useState } from 'react'
import Link from 'next/link'

export default function ForgotPasswordPage() {
  const [login, setLogin] = useState('')
  const [status, setStatus] = useState<'idle' | 'submitting' | 'sent'>('idle')
  const [errorMsg, setErrorMsg] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus('submitting')
    setErrorMsg('')
    try {
      const config = await (await fetch('/config')).json()
      const res = await fetch(`${config.restEndpoint}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: login }),
      })
      if (res.ok) {
        setStatus('sent')
        return
      }
      setErrorMsg(res.status === 429 ? 'Too many requests. Please try again in a few minutes.' : 'Could not send the reset link.')
    } catch {
      setErrorMsg('Could not reach the server. Please try again.')
    }
    setStatus('idle')
  }

  return (
    <div className="min-h-screen flex items-start justify-center px-4 pt-16 bg-brand-bg">
      <div className="max-w-md w-full p-8 rounded-xl border border-brand-border bg-brand-card shadow-sm text-brand-text">
        <h1 className="text-2xl font-bold mb-2">Reset your password</h1>
        {status === 'sent' ? (
          <p className="text-sm text-brand-muted">
            If an account matches, we have emailed it a reset link. The link works for one hour.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-brand-muted">Enter your email address or username and we will email you a reset link.</p>
            <input required autoFocus aria-label="Email address or username" placeholder="Email address or username"
              value={login} onChange={e => setLogin(e.target.value)}
              className="w-full px-3 py-2 border border-brand-border bg-brand-card rounded-md outline-none" />
            {errorMsg && <p className="text-sm text-red-600">{errorMsg}</p>}
            <button type="submit" disabled={status === 'submitting'}
              className="w-full py-2.5 px-4 bg-brand-solid text-white! font-medium rounded-md disabled:opacity-50">
              {status === 'submitting' ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}
        <Link href="/" className="inline-block mt-4 text-sm text-brand-link hover:underline">Back to sign in</Link>
      </div>
    </div>
  )
}
