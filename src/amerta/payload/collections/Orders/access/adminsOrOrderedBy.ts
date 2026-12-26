/**
 * @module Collections/Orders/Access
 * @title Admins or Ordered By Access
 * @description This access control allows admins to access all orders and customers to access their own orders.
 */

import type { Access, Where } from 'payload'

import { checkRole } from '@/amerta/access/checkRole'
import { User } from '@/payload-types'

export const adminsOrOrderedBy: Access = ({ req: { user } }) => {
  if (checkRole(['admin'], user as User)) {
    return true
  }

  // Nobody signed in: nothing (an empty id would match every unclaimed order)
  if (!user?.id) return false

  // Their own orders, and guest orders they claimed by verifying the same email
  return {
    or: [{ orderedBy: { equals: user.id } }, { claimedBy: { equals: user.id } }],
  } as Where
}
