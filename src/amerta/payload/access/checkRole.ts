import type { User } from '@/payload-types'

export const checkRole = (allRoles: User['roles'] = [], user?: User | null): boolean => {
  if (user) {
    if (
      allRoles?.some(role => {
        return user?.roles?.some(individualRole => {
          return individualRole === role
        })
      })
    )
      return true
  }

  return false
}

/**
 * Staff means an administrator: an account of the admin's Users collection with the admin role. Only administrators
 * can open the admin, so the same is true through /api and the shop's own endpoints (a Users account with the "user"
 * role, or a shop customer, is not staff).
 */
export const isStaff = (user?: unknown): boolean => {
  const account = user as { collection?: string; roles?: string[] | null } | null | undefined
  return account?.collection === 'users' && (account.roles || []).includes('admin')
}
