// lib/collections.ts
//
// A collection is a shareable list of whole organizations and individual
// projects. Backend: ortelius graphql/modules/products/collections.go.

import { graphqlQuery } from './graphql'
import { RELEASE_FIELDS, type ProductMember, type ProductRelease } from './products'

export interface CollectionSummary {
  key: string
  name: string
  description: string
  org_count: number
  project_count: number
  role?: string // the signed-in user's role: owner, editor or viewer
}

export interface Collection extends CollectionSummary {
  orgs: string[] // only the ones this user can see
  projects: ProductRelease[]
  hidden_count: number // entries this user cannot see
}

export type ItemKind = 'org' | 'project'

const FIELDS = `
  key name description role org_count project_count hidden_count orgs
  projects { ${RELEASE_FIELDS} }
`
const MEMBER_FIELDS = 'username role creator'

export async function fetchCollections (): Promise<CollectionSummary[]> {
  const res = await graphqlQuery<{ myCollections: CollectionSummary[] }>(
    'query MyCollections { myCollections { key name description role org_count project_count } }'
  )
  return res.myCollections ?? []
}

export async function fetchCollection (key: string): Promise<Collection> {
  const res = await graphqlQuery<{ softwareCollection: Collection }>(
    `query SoftwareCollection($key: String!) { softwareCollection(key: $key) { ${FIELDS} } }`, { key }
  )
  return res.softwareCollection
}

export async function createCollection (name: string, description: string): Promise<Collection> {
  const res = await graphqlQuery<{ createCollection: Collection }>(
    `mutation CreateCollection($name: String!, $description: String) {
       createCollection(name: $name, description: $description) { ${FIELDS} }
     }`, { name, description }
  )
  return res.createCollection
}

export async function updateCollection (key: string, name: string, description: string): Promise<Collection> {
  const res = await graphqlQuery<{ updateCollection: Collection }>(
    `mutation UpdateCollection($key: String!, $name: String!, $description: String!) {
       updateCollection(key: $key, name: $name, description: $description) { ${FIELDS} }
     }`, { key, name, description }
  )
  return res.updateCollection
}

export async function deleteCollection (key: string): Promise<void> {
  await graphqlQuery('mutation DeleteCollection($key: String!) { deleteCollection(key: $key) }', { key })
}

async function changeItem (mutation: 'addCollectionItem' | 'removeCollectionItem', key: string, kind: ItemKind, name: string): Promise<Collection> {
  const res = await graphqlQuery<Record<string, Collection>>(
    `mutation ChangeCollection($key: String!, $kind: String!, $name: String!) {
       ${mutation}(key: $key, kind: $kind, name: $name) { ${FIELDS} }
     }`, { key, kind, name }
  )
  return res[mutation]
}

export const addCollectionItem = (key: string, kind: ItemKind, name: string) => changeItem('addCollectionItem', key, kind, name)
export const removeCollectionItem = (key: string, kind: ItemKind, name: string) => changeItem('removeCollectionItem', key, kind, name)

export async function fetchCollectionMembers (key: string): Promise<ProductMember[]> {
  const res = await graphqlQuery<{ collectionMembers: ProductMember[] }>(
    `query CollectionMembers($key: String!) { collectionMembers(key: $key) { ${MEMBER_FIELDS} } }`, { key }
  )
  return res.collectionMembers ?? []
}

/** Invites, changes a role, or with an empty role removes. */
export async function setCollectionMember (key: string, username: string, role: string, email?: string): Promise<ProductMember[]> {
  const res = await graphqlQuery<{ setCollectionMember: ProductMember[] }>(
    `mutation SetCollectionMember($key: String!, $username: String!, $role: String!, $email: String) {
       setCollectionMember(key: $key, username: $username, role: $role, email: $email) { ${MEMBER_FIELDS} }
     }`, { key, username, role, email }
  )
  return res.setCollectionMember
}
