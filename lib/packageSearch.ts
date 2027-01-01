// Finding a package across the user's products, My Software or a collection. Backend: ortelius
// graphql/modules/products/search.go.
import { graphqlQuery } from './graphql'

export interface PackageUse {
  component: string
  version: string // the component's release
  package: string // purl without a version
  package_version: string
  endpoints: string[] // where this release is running
  products: { key: string, name: string }[]
}

// Accepts a package name or a question such as "where is log4j 2.14 running
// across all my products?".
export function parsePackageQuestion (question: string): { name: string, version: string } {
  const text = question.trim().replace(/[?.!]+$/, '')
    .replace(/^(where\s+(is|are|do\s+(we|i)\s+(use|run))|who\s+uses|find|search\s+for|show(\s+me)?)\s+/i, '')
    .replace(/\s+((running|used|deployed|installed)\b.*|(across|in|on)\s+(all\s+)?(of\s+)?(my|our)\b.*)$/i, '')
  const versioned = text.match(/^(.+?)(?:\s+(?:version\s+)?v?|@v?)(\d+(?:\.[\w-]+)*)$/i)
  return versioned ? { name: versioned[1], version: versioned[2] } : { name: text, version: '' }
}

export async function searchPackages (search: string, version: string): Promise<PackageUse[]> {
  const res = await graphqlQuery<{ packageSearch: PackageUse[] }>(
    `query PackageSearch($search: String!, $version: String) {
       packageSearch(search: $search, version: $version) {
         component version package package_version endpoints products { key name }
       }
     }`, { search, version }
  )
  return res.packageSearch ?? []
}

// The latest published releases of a collection, or of My Software without one.
export async function searchPublishedPackages (search: string, version: string, collection?: string): Promise<PackageUse[]> {
  const res = await graphqlQuery<{ publishedPackageSearch: PackageUse[] }>(
    `query PublishedPackageSearch($search: String!, $version: String, $collection: String) {
       publishedPackageSearch(search: $search, version: $version, collection: $collection) {
         component version package package_version endpoints products { key name }
       }
     }`, { search, version, collection }
  )
  return res.publishedPackageSearch ?? []
}
