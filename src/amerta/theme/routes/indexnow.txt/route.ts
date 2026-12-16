import configPromise from "@payload-config";
import { getPayload } from "payload";

/**
 * The store's IndexNow key (Settings → SEO), as plain text. The search engines read it here to check that the
 * addresses the store tells them about are its own. Not found while IndexNow is off.
 */
export async function GET() {
  const payload = await getPayload({ config: configPromise });
  const settings = (await payload.findGlobal({ slug: "settings" as any, depth: 0 })) as any;
  if (!settings?.indexNow || !settings?.indexNowKey) return new Response("Not found", { status: 404 });
  return new Response(settings.indexNowKey, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
