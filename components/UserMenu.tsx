'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import PersonIcon from '@mui/icons-material/Person'
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts'
import { roleLabel } from '@/lib/roles'
import LogoutIcon from '@mui/icons-material/Logout'

// Account menu for the header: avatar button that opens a small dropdown with
// the profile link and sign-out. Renders nothing when nobody is signed in
// (signed-out visitors sign in from the form on the Organizations page).
export default function UserMenu() {
  const { user, logout } = useAuth()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const handleMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!user) return null

  const displayName = user.username || user.email || 'Account'

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={() => setOpen(prev => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-link"
      >
        <div className="w-9 h-9 rounded-full bg-brand-solid hover:bg-blue-700 ring-2 ring-white dark:ring-brand-text shadow-md flex items-center justify-center text-white transition-colors">
          <PersonIcon sx={{ fontSize: 22 }} />
        </div>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-64 rounded-lg border border-brand-border bg-brand-card dark:bg-brand-card shadow-lg z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-brand-border">
            <div className="text-[14px] font-medium text-gray-900 truncate">{displayName}</div>
            {user.email && user.email !== displayName && (
              <div className="text-[12px] text-gray-500 truncate">{user.email}</div>
            )}
            <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-gray-500">
              {roleLabel(user.role)}
            </div>
          </div>
          <div className="p-1">
            <button
              role="menuitem"
              onClick={() => {
                setOpen(false)
                router.push('/profile')
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <PersonIcon sx={{ fontSize: 18 }} />
              My profile
            </button>
            {!!user.orgs?.length && (
              <button
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  router.push('/roles')
                }}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <ManageAccountsIcon sx={{ fontSize: 18 }} />
                User Roles
              </button>
            )}
            <button
              role="menuitem"
              onClick={async () => {
                setOpen(false)
                await logout()
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogoutIcon sx={{ fontSize: 18 }} />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}