import { NextResponse } from "next/server";
import configPromise from "@payload-config";
import { getPayload } from "payload";
import { agentsAllowed, shopTools } from "@/amerta/core/agents/shop-tools";

/**
 * The shop's Agentic Resource Discovery listing (https://agenticresourcediscovery.org/spec/, a proposal at
 * version 0.91): what AI agents can use here. One entry, the public read-only catalogue MCP at /mcp. Nothing of
 * the admin is listed. Off when the shop turns agents off in Settings, SEO.
 */
export async function GET(request: Request) {
  if (!(await agentsAllowed())) return new NextResponse("Not found", { status: 404 });
  const host = (request.headers.get("host") || new URL(request.url).host).toLowerCase().replace(/:\d+$/, "");
  const base = `https://${host}`;
  const payload = await getPayload({ config: configPromise });
  const settings = (await payload.findGlobal({ slug: "settings" as any, depth: 0 })) as any;
  const name = settings?.siteTitle || host;
  const description = `Search ${name}'s products, prices and stock, and find their pages. Read-only.`;
  return NextResponse.json(
    {
      entries: [
        {
          "@context": "https://agenticresourcediscovery.org/context/v1",
          identifier: `urn:air:${host}:shop:catalog`,
          displayName: `${name} catalogue`,
          type: "application/mcp-server-card+json",
          description,
          tags: ["shop", "ecommerce", "catalogue"],
          capabilities: ["ProductSearch", "ProductDetails", "Categories", "StoreInfo"],
          representativeQueries: [`find products at ${name}`, `is this ${name} product in stock`, `what categories does ${name} sell`],
          data: {
            name: `${host}/catalog`,
            title: `${name} catalogue`,
            description,
            version: "1.0.0",
            remotes: [{ type: "streamable-http", url: `${base}/mcp` }],
            tools: shopTools.map(({ name: tool, description: what }) => ({ name: tool, description: what })),
          },
        },
      ],
    },
    { headers: { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" } },
  );
}
