/**
 * @module Collections/Pages/Handlers
 * @title Remove Page Version Handler
 * @description This handler removes a specific version of a page. It validates the request, checks for the version's existence, and deletes it if found.
 */

import { PayloadRequest } from "payload";
import { at } from "@/amerta/i18n/admin";
import { isStaff } from "@/amerta/access/checkRole";

export const removeVersion = async (req: PayloadRequest) => {
  // Endpoints skip the collection's access rules: only staff may delete a page's history (it answered anyone)
  if (!isStaff(req.user)) {
    return Response.json({ message: at("common_forbidden", null, req) }, { status: 403 });
  }
  const versionId: string = req.routeParams?.versionId as string;

  if (!versionId) {
    return Response.json({ message: at("pages_missingVersionId", null, req) }, { status: 400 });
  }

  try {
    await req.payload.findVersions({
      where: {
        id: {
          equals: versionId,
        },
      },
      collection: "pages",
    });

    const db = req.payload.db;

    await db.deleteVersions({
      collection: "pages",
      req,
      where: {
        id: {
          equals: versionId,
        },
      },
    });

    return Response.json({ message: at("pages_versionDeleted", null, req) }, { status: 200 });
  } catch (error: any) {
    req.payload.logger.error({ msg: "Error deleting page version", error });
    return Response.json({ message: at("pages_versionDeleteFailed", { error: error.message }, req) }, { status: 500 });
  }
};
