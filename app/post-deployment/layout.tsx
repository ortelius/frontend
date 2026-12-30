import React from 'react'
import MemberOnly from '@/components/MemberOnly'

export default function PostDeploymentLayout ({ children }: { children: React.ReactNode }) {
  return <MemberOnly>{children}</MemberOnly>
}
