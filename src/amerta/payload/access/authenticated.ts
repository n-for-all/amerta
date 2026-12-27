import type { AccessArgs } from 'payload'

import type { User } from '@/payload-types'
import { isStaff } from "@/amerta/access/checkRole";

type isAuthenticated = (args: AccessArgs<User>) => boolean

/** Signed in to the admin (staff). A signed-in shop customer is a user too in Payload, and must not pass. */
export const authenticated: isAuthenticated = ({ req: { user } }) => {
  return isStaff(user)
}
