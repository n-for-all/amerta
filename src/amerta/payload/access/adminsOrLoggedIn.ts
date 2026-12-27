

import { Access, AccessArgs } from 'payload'
import { checkRole } from './checkRole'
import type { User } from '@/payload-types'
import { isStaff } from "@/amerta/access/checkRole";

export const adminsOrLoggedIn: Access = ({ req }: AccessArgs<User>) => {
  if (checkRole(['admin'], req.user as User)) {
    return true
  }

  // Staff only: a signed-in shop customer is a user too
  return isStaff(req.user)
}
