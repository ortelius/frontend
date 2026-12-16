// lib/favorites.ts
//
// User-facing name: "My Software" (monitored software). The API, GraphQL fields
// and stored favorite_orgs list keep their original names so existing
// selections carry over with no backend or data migration.
//
// Favorite orgs are stored on the user's profile server-side, not in
// localStorage — they need to follow the user across devices/sessions.
//
// BACKEND STATUS: implemented server-side (myFavoriteOrgs query and
// toggleFavoriteOrg mutation in ortelius graphql/modules/users). Note that
// toggleFavoriteOrg is a toggle, not an idempotent add: check the current list
// before calling it when the intent is "make sure this org is a favorite".
//
// Schema:
//
//   type User {
//     ...
//     favorite_orgs: [String!]!
//   }
//
//   extend type Query {
//     myFavoriteOrgs: [String!]!
//   }
//
//   extend type Mutation {
//     toggleFavoriteOrg(orgName: String!): [String!]!  # returns the updated list
//   }

import { graphqlQuery } from './graphql'

export const GET_MY_FAVORITE_ORGS = `
  query GetMyFavoriteOrgs {
    myFavoriteOrgs
  }
`

export const TOGGLE_FAVORITE_ORG = `
  mutation ToggleFavoriteOrg($orgName: String!) {
    toggleFavoriteOrg(orgName: $orgName)
  }
`

interface GetMyFavoriteOrgsResponse {
  myFavoriteOrgs: string[]
}

interface ToggleFavoriteOrgResponse {
  toggleFavoriteOrg: string[]
}

/**
 * Fetch the current user's favorite orgs from the backend.
 * Returns an empty list (and logs) if the user is unauthenticated or the
 * backend call fails — callers should already be gating this behind a
 * logged-in check, so a failure here should not crash the page.
 */
export async function fetchFavoriteOrgs(): Promise<string[]> {
  try {
    const response = await graphqlQuery<GetMyFavoriteOrgsResponse>(GET_MY_FAVORITE_ORGS)
    return Array.isArray(response.myFavoriteOrgs) ? response.myFavoriteOrgs : []
  } catch (error) {
    // "authentication required" is an expected outcome, not a fault: the
    // session expired or the user is signed out, and there is simply no list to
    // show. Log it quietly so it does not raise the dev error overlay.
    if (error instanceof Error && /authentication required/i.test(error.message)) {
      console.warn('Favorite orgs not loaded: authentication required')
    } else {
      console.error('Failed to fetch favorite orgs:', error)
    }
    return []
  }
}

/**
 * Toggle a single org's favorite status on the server and return the
 * updated full list. Throws on failure so the caller can roll back any
 * optimistic UI update.
 */
export async function toggleFavoriteOrgOnServer(orgName: string): Promise<string[]> {
  const response = await graphqlQuery<ToggleFavoriteOrgResponse>(TOGGLE_FAVORITE_ORG, { orgName })
  return Array.isArray(response.toggleFavoriteOrg) ? response.toggleFavoriteOrg : []
}