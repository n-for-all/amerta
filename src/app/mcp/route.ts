// Route implementation lives in the theme so each site can override it:
// copy src/amerta/theme/routes/mcp/route.ts to src/theme/routes/mcp/route.ts and edit it there.
export { GET, POST, OPTIONS } from "@/amerta/theme/routes/mcp/route";

export const dynamic = "force-dynamic";
