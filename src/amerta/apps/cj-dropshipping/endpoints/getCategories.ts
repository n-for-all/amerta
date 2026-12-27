import { Endpoint, PayloadRequest } from "payload";
import { withGuard } from "@/amerta/utilities/withGuard";
import { at } from "@/amerta/i18n/admin";
import { CJClient } from "../services/cjClient";

export const getCategoriesEndpoint: Endpoint = {
  path: "/cj-dropshipping/categories",
  method: "get",
  handler: withGuard(async (req: PayloadRequest) => {
    try {

      const categories = await CJClient.getCategories();
      return Response.json({
        success: true,
        categories,
      });
    } catch (err: any) {
      return Response.json(
        {
          error: err.message || at("cj_ep_categoriesFailed", null, req),
        },
        { status: 400 },
      );
    }
  }),
};
