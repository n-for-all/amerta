// Route implementation lives in the theme so each site can override it:
// copy src/amerta/theme/routes/(ecommerce)/[locale]/(main)/[slug]/page.tsx to src/theme/routes/(ecommerce)/[locale]/(main)/[slug]/page.tsx and edit it there.
export { default, generateMetadata, generateStaticParams } from "@/amerta/theme/routes/(ecommerce)/[locale]/(main)/[slug]/page";

// Route segment config must be declared in this file (Next.js reads it at build time).
// Always rendered per request. A shop with published pages already ends up this way, because the page and its
// layout read the request. A shop with no pages yet was treated as fully prepared ahead of time instead, and then
// every unknown address answered with a server error instead of "not found".
export const dynamic = "force-dynamic";
