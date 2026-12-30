import React from 'react'
import Link from 'next/link'

/** The Post-Deployment CVE Exposure button, greyed out when nothing is deployed. */
export default function PostDeploymentLink ({ href, className, deployed, onClick }: {
  href: string
  className: string
  deployed: boolean // false only once it is known that nothing is deployed
  onClick?: () => void
}) {
  const label = 'Post-Deployment CVE Exposure'
  if (deployed) return <Link href={href} onClick={onClick} className={className}>{label}</Link>
  return (
    <span role="link" aria-disabled="true" title="No software is deployed to endpoints" className={`${className} opacity-50 cursor-not-allowed hover:opacity-50!`}>
      {label}
    </span>
  )
}
