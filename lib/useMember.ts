import { useAuth } from '@/context/AuthContext'

/**
 * Whether the user is signed in, and so has their own My Software and My
 * Products. Signed-out visitors only get Discover Software. What someone may do
 * in another person's organization or product depends on their role there.
 */
export function useMember () {
  const { user, isLoading } = useAuth()
  return { isMember: !!user, isLoading }
}
