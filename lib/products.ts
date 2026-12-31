// lib/products.ts
//
// A product is a user-owned collection of releases that can span organizations.
// Backend: ortelius graphql/modules/products.

import { graphqlQuery } from './graphql'
import type { OrgAggregatedRelease } from './types'

/** Stored as the version when an entry should follow the newest release. */
export const LATEST = '@latest'

export interface ProductRelease {
  name: string
  version: string // a pinned version, or LATEST
  resolved_version?: string | null // the version in use
  org: string | null
  available?: boolean
  pending?: boolean // registered for scanning, nothing imported yet
  critical?: number
  high?: number
  medium?: number
  low?: number
  dependency_count?: number
  synced_endpoint_count?: number
  endpoint_names?: string[]
  post_deployment?: OrgAggregatedRelease['post_deployment']
  since_publish?: OrgAggregatedRelease['since_publish']
}

export interface ReleaseCandidate {
  name: string
  org: string | null
  versions: string[] // newest first
}

export interface ProductSummary {
  key: string
  name: string
  description: string
  release_count: number
  role?: string // the signed-in user's role: owner, editor or viewer
}

export interface Product extends ProductSummary {
  releases: ProductRelease[]
}

export const RELEASE_FIELDS = `
  name version resolved_version org available pending critical high medium low
  dependency_count synced_endpoint_count endpoint_names
  post_deployment {
    new_total new_critical new_high new_medium new_low known_exploited
    impacted_endpoints impacted_endpoint_names fixes_available last_deployment oldest_unresolved_days
  }
  since_publish {
    new_total new_critical new_high new_medium new_low last_published oldest_unresolved_days
  }
`

const PRODUCT_FIELDS = `
  key name description release_count role
  releases { ${RELEASE_FIELDS} }
`

export async function fetchProducts (): Promise<ProductSummary[]> {
  const res = await graphqlQuery<{ myProducts: ProductSummary[] }>(
    'query MyProducts { myProducts { key name description release_count role } }'
  )
  return res.myProducts ?? []
}

export async function fetchProduct (key: string): Promise<Product> {
  const res = await graphqlQuery<{ product: Product }>(
    `query Product($key: String!) { product(key: $key) { ${PRODUCT_FIELDS} } }`, { key }
  )
  return res.product
}

/** The latest release of each project in an organization. */
export async function fetchOrgComponents (org: string): Promise<ProductRelease[]> {
  const res = await graphqlQuery<{ orgComponents: ProductRelease[] }>(
    `query OrgComponents($org: String!) { orgComponents(org: $org) { ${RELEASE_FIELDS} } }`, { org }
  )
  return res.orgComponents ?? []
}

export async function searchReleases (search: string): Promise<ReleaseCandidate[]> {
  const res = await graphqlQuery<{ releaseCandidates: ReleaseCandidate[] }>(
    'query ReleaseCandidates($search: String!) { releaseCandidates(search: $search) { name org versions } }', { search }
  )
  return res.releaseCandidates ?? []
}

export interface SuggestedRelease {
  name: string // release name, or "owner/repo" when not yet in Ortelius
  provider: string
  versions: string[] // newest first
  sbom_version: string
  org: string
  used_by: string[]
  packages: string[]
  package_count: number
  vulnerability_count: number
  critical: number
  high: number
  medium: number
  low: number
}

export interface ProductSuggestions {
  releases_analyzed: number
  releases_without_sbom: number
  packages_total: number
  packages_mapped: number
  available: SuggestedRelease[]
  not_tracked: SuggestedRelease[]
  not_tracked_total: number
}

const SUGGESTION_FIELDS = 'name org provider versions sbom_version used_by packages package_count vulnerability_count critical high medium low'

export async function fetchProductSuggestions (key: string): Promise<ProductSuggestions> {
  const res = await graphqlQuery<{ productSuggestions: ProductSuggestions }>(
    `query ProductSuggestions($key: String!) {
      productSuggestions(key: $key) {
        releases_analyzed releases_without_sbom packages_total packages_mapped not_tracked_total
        available { ${SUGGESTION_FIELDS} }
        not_tracked { ${SUGGESTION_FIELDS} }
      }
    }`, { key }
  )
  return res.productSuggestions
}

export async function createProduct (name: string, description: string): Promise<Product> {
  const res = await graphqlQuery<{ createProduct: Product }>(
    `mutation CreateProduct($name: String!, $description: String) {
      createProduct(name: $name, description: $description) { ${PRODUCT_FIELDS} }
    }`, { name, description }
  )
  return res.createProduct
}

export async function updateProduct (key: string, name: string, description: string): Promise<Product> {
  const res = await graphqlQuery<{ updateProduct: Product }>(
    `mutation UpdateProduct($key: String!, $name: String!, $description: String!) {
      updateProduct(key: $key, name: $name, description: $description) { ${PRODUCT_FIELDS} }
    }`, { key, name, description }
  )
  return res.updateProduct
}

export async function deleteProduct (key: string): Promise<void> {
  await graphqlQuery('mutation DeleteProduct($key: String!) { deleteProduct(key: $key) }', { key })
}

async function changeRelease (mutation: 'addProductRelease' | 'removeProductRelease', key: string, release: Pick<ProductRelease, 'name' | 'version'>): Promise<Product> {
  const res = await graphqlQuery<Record<string, Product>>(
    `mutation ChangeProductRelease($key: String!, $name: String!, $version: String!) {
      ${mutation}(key: $key, name: $name, version: $version) { ${PRODUCT_FIELDS} }
    }`, { key, name: release.name, version: release.version }
  )
  return res[mutation]
}

export const addProductRelease = async (key: string, release: Pick<ProductRelease, 'name' | 'version'>) =>
  await changeRelease('addProductRelease', key, release)

export const removeProductRelease = async (key: string, release: ProductRelease) =>
  await changeRelease('removeProductRelease', key, release)

/** Records the version each component resolves to as deployed on an endpoint. */
export async function addProductEndpoints (key: string, endpoints: { name: string, endpoint: string }[], replace: boolean): Promise<Product> {
  const res = await graphqlQuery<{ addProductEndpoints: Product }>(
    `mutation AddProductEndpoints($key: String!, $endpoints: [ComponentEndpoint!]!, $replace: Boolean) { addProductEndpoints(key: $key, endpoints: $endpoints, replace: $replace) { ${PRODUCT_FIELDS} } }`,
    { key, endpoints, replace }
  )
  return res.addProductEndpoints
}

/** Where a component runs now, or ran until it was removed. */
export interface ComponentDeployment {
  name: string
  endpoint: string
  version: string
  since: string
  ended_at: string | null // null while it is running
  ended_by: string
  removable: boolean // added by hand by the user or their organization
}

export async function fetchProductDeployments (key: string): Promise<ComponentDeployment[]> {
  const res = await graphqlQuery<{ productDeployments: ComponentDeployment[] }>(
    'query ProductDeployments($key: String!) { productDeployments(key: $key) { name endpoint version since ended_at ended_by removable } }', { key }
  )
  return res.productDeployments ?? []
}

export async function removeProductEndpoint (key: string, name: string, endpoint: string): Promise<Product> {
  const res = await graphqlQuery<{ removeProductEndpoint: Product }>(
    `mutation RemoveProductEndpoint($key: String!, $name: String!, $endpoint: String!) { removeProductEndpoint(key: $key, name: $name, endpoint: $endpoint) { ${PRODUCT_FIELDS} } }`,
    { key, name, endpoint }
  )
  return res.removeProductEndpoint
}

export interface ProductMember {
  username: string
  role: string
  creator: boolean // made the product, so always an Administrator
}

export async function fetchProductMembers (key: string): Promise<ProductMember[]> {
  const res = await graphqlQuery<{ productMembers: ProductMember[] }>(
    'query ProductMembers($key: String!) { productMembers(key: $key) { username role creator } }', { key }
  )
  return res.productMembers ?? []
}

/** Adds a person, changes their role, or with an empty role removes them. */
export async function setProductMember (key: string, username: string, role: string, email?: string): Promise<ProductMember[]> {
  const res = await graphqlQuery<{ setProductMember: ProductMember[] }>(
    'mutation SetProductMember($key: String!, $username: String!, $role: String!, $email: String) { setProductMember(key: $key, username: $username, role: $role, email: $email) { username role creator } }',
    { key, username, role, email }
  )
  return res.setProductMember ?? []
}
