'use client'

// The Help button at the right end of the top navigation bar. It opens the Using
// Ortelius guide.
import React from 'react'
import QuestionMarkIcon from '@mui/icons-material/QuestionMark'

const GUIDE = 'https://docs.ortelius.io/guides/using-ortelius/'

export default function HelpLink () {
  return (
    <a
      href={GUIDE}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Help for this page (opens in a new tab)"
      title="Help"
      className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-link"
    >
      {/* Same circle as the account button in UserMenu */}
      <div className="w-9 h-9 rounded-full bg-brand-solid hover:bg-blue-700 ring-2 ring-white dark:ring-brand-text shadow-md flex items-center justify-center text-white transition-colors">
        <QuestionMarkIcon sx={{ fontSize: 22 }} aria-hidden="true" />
      </div>
    </a>
  )
}
