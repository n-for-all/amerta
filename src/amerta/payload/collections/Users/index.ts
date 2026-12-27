/**
 * @module Collections/Users
 * @title Users Collection
 * @description This module defines the collections related to the users functionality in Amerta, including user details, roles, and related handlers.
 */

import type { CollectionConfig } from "payload";

import { admins } from "@/amerta/access/admins";
import adminsAndUser from "./access/adminsAndUser";
import { checkRole } from "@/amerta/access/checkRole";
import { ensureFirstUserIsAdmin } from "./hooks/ensureFirstUserIsAdmin";
import { loginAfterCreate } from "./hooks/loginAfterCreate";
import validateBeforeChange from "./hooks/validateBeforeChange";
import { NextResponse } from "next/server";
import { User } from "@/payload-types";
import { L, S } from "@/amerta/i18n/admin";

const Users: CollectionConfig = {
  slug: "users",
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "email"],
    group: S("nav_manage"),
  },
  access: {
    read: adminsAndUser,
    // Only an administrator adds staff. The very first account is made on Payload's first-register page, which
    // does not ask; a stranger posting to /api/users must not get a staff account.
    create: admins,
    update: adminsAndUser,
    delete: admins,
    admin: ({ req: { user } }) => checkRole(["admin"], user as User),
  },
  hooks: {
    beforeChange: [validateBeforeChange],
    afterChange: [loginAfterCreate],
  },
  auth: true,
  fields: [
    {
      name: "name",
      label: L("cron_name"),
      type: "text",
    },
    {
      name: "roles",
      label: L("label_roles"),
      type: "select",
      hasMany: true,
      defaultValue: ["user"],
      options: [
        {
          label: L("label_admin"),
          value: "admin",
        },
        {
          label: L("label_user"),
          value: "user",
        },
      ],
      hooks: {
        beforeChange: [ensureFirstUserIsAdmin],
      },
      access: {
        read: admins,
        create: admins,
        update: admins,
      },
    },
    {
      name: "skipSync",
      label: L("label_skipSync"),
      type: "checkbox",
      admin: {
        position: "sidebar",
        readOnly: true,
        hidden: true,
      },
    },
  ],
  endpoints: [
    {
      path: "/me",
      method: "get",
      handler: async (req) => {
        if (req.user && checkRole(["admin"], req.user as User)) {
          return NextResponse.json({ user: req.user });
        } else {
          return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
      },
    },
  ],
  timestamps: true,
};

export default Users;
