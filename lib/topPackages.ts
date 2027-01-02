// The Top 10 Vulnerable Packages by Affected Projects report. It is public.
import { graphqlQuery } from './graphql'

export interface VulnerablePackage {
  purl: string
  name: string
  total_projects: number
  affected_projects: number
  exposure: number // percentage of the projects using it that are affected
  critical: number
  high: number
  org: string // organization with a card for it, or ''
  search: string // what to search for to add that organization
}

export interface VulnerablePackageReport {
  ecosystems: string[] // PURL types
  ecosystem: string
  packages: VulnerablePackage[]
  generated_at: string
}

const NAMES: Record<string, string> = {
  golang: 'Go', pypi: 'Python', maven: 'Java (Maven)', npm: 'npm', nuget: '.NET (NuGet)', cargo: 'Rust',
  gem: 'Ruby', composer: 'PHP', apk: 'Alpine / Wolfi', deb: 'Debian / Ubuntu', hex: 'Elixir (Hex)',
  pub: 'Dart (Pub)', cocoapods: 'CocoaPods', julia: 'Julia', github: 'GitHub', generic: 'Generic'
}

export const ecosystemName = (type: string) => NAMES[type] ?? type

export async function fetchVulnerablePackages (ecosystem: string): Promise<VulnerablePackageReport> {
  const res = await graphqlQuery<{ vulnerablePackages: VulnerablePackageReport }>(
    `query VulnerablePackages($ecosystem: String) {
       vulnerablePackages(ecosystem: $ecosystem) {
         ecosystems ecosystem generated_at
         packages { purl name total_projects affected_projects exposure critical high org search }
       }
     }`, { ecosystem }
  )
  return res.vulnerablePackages
}
