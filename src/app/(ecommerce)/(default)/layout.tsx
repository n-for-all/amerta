// Route implementation lives in the theme so each site can override it:
// copy src/amerta/theme/routes/(ecommerce)/(default)/layout.tsx to src/theme/routes/(ecommerce)/(default)/layout.tsx and edit it there.
export { default, metadata } from "@/amerta/theme/routes/(ecommerce)/(default)/layout";

// Route segment config must be declared in this file (Next.js reads it at build time).
// Shop pages are rendered per request: they read the shop's database and the visitor's request. Saying so here lets
// Amerta compile on a machine that cannot reach the shop's database (a build service), instead of failing there.
export const dynamic = "force-dynamic";
