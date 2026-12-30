import React from 'react'
import MemberOnly from '@/components/MemberOnly'

export default function RolesLayout ({ children }: { children: React.ReactNode }) {
  return <MemberOnly>{children}</MemberOnly>
}
