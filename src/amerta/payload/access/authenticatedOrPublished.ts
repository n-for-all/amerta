import type { Access } from 'payload'
import { isStaff } from "@/amerta/access/checkRole";

/** Staff see drafts too; everyone else (a signed-in shop customer included) only what is published. */
export const authenticatedOrPublished: Access = ({ req: { user } }) => {
  if (isStaff(user)) {
    return true
  }

  return {
    _status: {
      equals: 'published',
    },
  }
}
