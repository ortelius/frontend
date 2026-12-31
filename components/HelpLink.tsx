'use client'

// The Help button at the bottom right of every page. It opens the Using
// Ortelius guide.
import React from 'react'
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined'

const GUIDE = 'https://docs.ortelius.io/guides/using-ortelius/'

export default function HelpLink () {
  return (
    <a
      href={GUIDE}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Help for this page (opens in a new tab)"
      className="fixed bottom-1 right-3 z-50 inline-flex items-center gap-1 rounded-full border border-brand-border bg-brand-card px-3 py-1 text-xs font-semibold text-brand-text shadow-md hover:bg-brand-raised focus-visible:ring-2 focus-visible:ring-brand-link"
    >
      <HelpOutlineIcon sx={{ fontSize: 16 }} aria-hidden="true" />
      Help
    </a>
  )
}
