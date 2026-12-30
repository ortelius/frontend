// The roles a person holds in an organization or a product. The backend's
// "owner" and "editor" are called Administrator and Contributor here.
export const ROLES = [
  {
    value: 'owner',
    label: 'Administrator',
    description: 'Manages the organization or product: invites Viewers and Contributors, and can make others Administrators with the same access.'
  },
  {
    value: 'editor',
    label: 'Contributor',
    description: 'Builds and maintains software inventories and product tech stacks. Cannot manage other users.'
  },
  {
    value: 'viewer',
    label: 'Viewer',
    description: 'Monitors software, products and vulnerabilities, and sees all associated screens. Cannot make changes.'
  }
] as const

// "admin" is an older name that carries Administrator rights.
export const roleValue = (role: string) => role === 'admin' ? 'owner' : role
export const roleLabel = (role: string) => ROLES.find(r => r.value === roleValue(role))?.label ?? role
export const canAdminister = (role?: string) => role === 'owner' || role === 'admin'
export const canContribute = (role?: string) => canAdminister(role) || role === 'editor'
