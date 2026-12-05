// Route implementation lives in the theme so each site can override it:
// copy src/amerta/theme/routes/.well-known/ard.json/route.ts to src/theme/routes/.well-known/ard.json/route.ts and edit it there.
export { GET } from "@/amerta/theme/routes/.well-known/ard.json/route";

export const dynamic = "force-dynamic";
