'use client'

// Shown when the server refused the GitHub connection it was sent back with.
import React, { useEffect, useState } from 'react'

export default function GitHubConnectError () {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(new URLSearchParams(window.location.search).get('github_error') === 'installation')
  }, [])

  if (!failed) return null
  return (
    <p role="alert" className="md:col-span-2 lg:col-span-2 rounded-lg bg-sev-critical-bg p-3 text-sm text-sev-critical-text">
      GitHub was not connected: we could not confirm that the installation belongs to your GitHub account. Please try connecting again.
    </p>
  )
}
