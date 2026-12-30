// The signed-in user's own tags on organizations, used to filter My Software.
import { graphqlQuery } from './graphql'

export type OrgTags = Record<string, string[]>

interface Entry { org: string, tags: string[] }

const byOrg = (entries: Entry[] | null): OrgTags =>
  Object.fromEntries((entries ?? []).map(e => [e.org, e.tags]))

export async function fetchOrgTags (): Promise<OrgTags> {
  const res = await graphqlQuery<{ myOrgTags: Entry[] }>('query MyOrgTags { myOrgTags { org tags } }')
  return byOrg(res.myOrgTags)
}

export async function saveOrgTags (orgName: string, tags: string[]): Promise<OrgTags> {
  const res = await graphqlQuery<{ setOrgTags: Entry[] }>(
    `mutation SetOrgTags($orgName: String!, $tags: [String!]!) {
      setOrgTags(orgName: $orgName, tags: $tags) { org tags }
    }`,
    { orgName, tags }
  )
  return byOrg(res.setOrgTags)
}
