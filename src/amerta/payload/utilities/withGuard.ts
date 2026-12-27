import { PayloadHandler } from "payload";
import { checkRole } from "@/amerta/access/checkRole";
import { User } from "@/payload-types";

export const withGuard = (handler: PayloadHandler): PayloadHandler => {
  return async (req) => {
    // An administrator signed in to the admin: a shop customer is a user too, and must never pass, whatever their record holds
    if (!req.user || req.user.collection !== "users" || !checkRole(["admin"], req.user as User)) {
      return Response.json({ message: "Unauthorized" }, { status: 401 });
    }

    return handler(req);
  };
};