import { useAuth } from '@/context/AuthContext'

/**
 * Whether the signed-in user belongs to an organization. Signed-out visitors
 * and users with no organization only get Discover Software.
 */
export function useMember () {
  const { user, isLoading } = useAuth()
  return { isMember: !!user?.orgs?.length, isLoading }
}
