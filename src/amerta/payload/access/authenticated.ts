import type { AccessArgs } from 'payload'

import type { User } from '@/payload-types'

type isAuthenticated = (args: AccessArgs<User>) => boolean

/** Signed in to the admin (staff). A signed-in shop customer is a user too in Payload, and must not pass. */
export const authenticated: isAuthenticated = ({ req: { user } }) => {
  return (user as { collection?: string } | null)?.collection === 'users'
}
