import { Access, AccessArgs } from "payload";
import type { User } from "@/payload-types";
import { isStaff } from "@/amerta/access/checkRole";

/**
 * Staff: every one. A signed-in customer: only their own. Anyone else: none. (The name is older than the rule: a
 * visitor who is not signed in keeps a wishlist in the browser, and the shop's own code reaches the collection with
 * the local API, which does not ask; through /api a stranger once could read, change or delete anyone's wishlist.)
 */
export const customerOrAnonymous: Access = ({ req }: AccessArgs<User>) => {
  if (isStaff(req.user)) return true;

  if (req.user?.collection === "customers") {
    return {
      customer: {
        equals: req.user.id,
      },
    };
  }

  return false;
};
