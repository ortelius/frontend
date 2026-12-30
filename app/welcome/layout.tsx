import React from 'react'
import MemberOnly from '@/components/MemberOnly'

export default function Layout ({ children }: { children: React.ReactNode }) {
  return <MemberOnly>{children}</MemberOnly>
}
