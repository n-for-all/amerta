import { PayloadHandler } from "payload";
import { at } from "@/amerta/i18n/admin";
import { checkRole } from "@/amerta/access/checkRole";
import { User } from "@/payload-types";
import { revalidatePath } from "next/cache";

export const generateSitemapsHandler: PayloadHandler = async (req) => {
  if (!req.user || !checkRole(["admin"], req.user as User)) {
    return Response.json({ error: at("common_unauthorized", null, req) }, { status: 401 });
  }
  
  try {
    // Revalidate the native Next.js sitemap route
    revalidatePath("/sitemap.xml");
    revalidatePath("/sitemap.xml", "page");
    revalidatePath("/", "layout");
    
    return Response.json({ success: true, message: at("settings_sitemapRefreshed", null, req) });
  } catch (error: any) {
    console.error("Sitemap revalidation error:", error);
    return Response.json({ error: at("settings_sitemapRefreshFailed", null, req), details: error.message }, { status: 500 });
  }
};
