import { NextResponse } from "next/server";
import { agentsAllowed, shopTools } from "@/amerta/core/agents/shop-tools";

/**
 * The shop's public MCP, for AI agents that shop on someone's behalf: read-only, no sign-in, the catalogue as
 * a visitor sees it (see core/agents/shop-tools.ts). Streamable HTTP without sessions: every request is a
 * JSON-RPC message answered with JSON. Listed in /.well-known/ard.json. The admin's own MCP is a different one,
 * behind keys, and is never listed.
 */

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const HEADERS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Mcp-Protocol-Version, Accept", "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store" };

const reply = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const failure = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

const answer = async (message: any) => {
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") return failure(message?.id, -32600, "Not a JSON-RPC 2.0 request.");
  const { id, method, params } = message;
  if (id === undefined) return null; // a notification, such as notifications/initialized: nothing to answer
  switch (method) {
    case "initialize":
      return reply(id, {
        protocolVersion: VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "shop", title: "Shop catalogue", version: "1.0.0" },
        instructions: "Read-only access to this shop's catalogue. Search with search_products, then open one with get_product. Send shoppers to the product's url to buy.",
      });
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, { tools: shopTools.map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } })) });
    case "tools/call": {
      const tool = shopTools.find((each) => each.name === params?.name);
      if (!tool) return failure(id, -32602, "There is no tool by that name.");
      try {
        const result = await tool.run(params?.arguments || {});
        return reply(id, { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result });
      } catch (error) {
        return reply(id, { content: [{ type: "text", text: (error as Error).message }], isError: true });
      }
    }
    default:
      return failure(id, -32601, "This server does not offer that method.");
  }
};

export async function POST(request: Request) {
  if (!(await agentsAllowed())) return new NextResponse("Not found", { status: 404 });
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(failure(null, -32700, "The request is not JSON."), { status: 400, headers: HEADERS });
  }
  const messages = Array.isArray(body) ? body.slice(0, 20) : [body];
  const answers = (await Promise.all(messages.map(answer))).filter(Boolean);
  if (!answers.length) return new NextResponse(null, { status: 202, headers: HEADERS });
  return NextResponse.json(Array.isArray(body) ? answers : answers[0], { headers: HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HEADERS });
}

// No stream to open and no session to end: everything is answered on POST
export async function GET() {
  return new NextResponse("Method not allowed", { status: 405, headers: { ...HEADERS, Allow: "POST, OPTIONS" } });
}
