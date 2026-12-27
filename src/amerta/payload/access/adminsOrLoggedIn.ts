

import { Access, AccessArgs } from 'payload'
import { checkRole } from './checkRole'
import type { User } from '@/payload-types'

export const adminsOrLoggedIn: Access = ({ req }: AccessArgs<User>) => {
  if (checkRole(['admin'], req.user as User)) {
    return true
  }

  // Staff only: a signed-in shop customer is a user too
  return (req.user as { collection?: string } | null)?.collection === 'users'
}
