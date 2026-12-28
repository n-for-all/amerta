/* eslint-disable */
import { withPayload } from "@payloadcms/next/withPayload";
import bundleAnalyzer from "@next/bundle-analyzer";
import fs from "fs";
import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const url = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000';
const host = new URL(url).host;
const allowSourceMaps = process.env.NODE_ALLOW_SOURCE_MAPS === "true";
// A site that symlinks src/amerta to a local Amerta checkout (for live core changes in development) sets
// AMERTA_WORKSPACE_ROOT to a folder containing both projects, so Turbopack may read the linked files
const workspaceRoot = process.env.AMERTA_WORKSPACE_ROOT ? path.resolve(process.env.AMERTA_WORKSPACE_ROOT) : path.join(dirname, "./");
// The site's languages, from the `languages` entry of src/theme/extend.ts, like { default: "ar", admin: "en" }:
// "default" is the language served without a prefix (the others at /en, /fr and so on), "admin" the language of
// the admin's screens. They are needed when the shop is compiled, so the code that runs in the browser knows them
// too. The file is read as text, never run, so the two are written as plain quoted values.
// DEFAULT_LOCALE and ADMIN_LANGUAGE in the environment win over the file.
function readSiteLanguages() {
  const file = path.join(dirname, "src/theme/extend.ts");
  if (!fs.existsSync(file)) return {};
  try {
    const ts = createRequire(import.meta.url)("typescript");
    const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const found = {};
    const visit = (node) => {
      if (ts.isPropertyAssignment(node) && node.name.getText(source) === "languages" && ts.isObjectLiteralExpression(node.initializer)) {
        for (const entry of node.initializer.properties) {
          if (ts.isPropertyAssignment(entry) && ts.isStringLiteralLike(entry.initializer)) found[entry.name.getText(source).replace(/["']/g, "")] = entry.initializer.text;
        }
        return;
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return found;
  } catch (error) {
    console.warn("The languages in src/theme/extend.ts could not be read; English is used.", error);
    return {};
  }
}
const siteLanguages = readSiteLanguages();
const defaultLocale = process.env.DEFAULT_LOCALE || siteLanguages.default || "en";
const adminLanguage = process.env.ADMIN_LANGUAGE || siteLanguages.admin || "en";
// Where the admin is served: PAYLOAD_ADMIN_ROUTE, like /manage-k7q2x9 (it lives in the app's admin folder, which
// such an address is passed on to). Fixed when the shop is compiled. With an address of its own, /admin answers
// "not found" like any missing page, so the admin, and what it is built with, cannot be found by trying /admin.
const adminPath = (process.env.PAYLOAD_ADMIN_ROUTE || "/admin").replace(/^\/+|\/+$/g, "") || "admin";

const nextConfig = (phase, { defaultConfig }) => {
  const isProdBuild = phase === "phase-production-build";

  const config = withBundleAnalyzer(
    withPayload(
      {
        logging: {
          fetches: {
            fullUrl: !isProdBuild,
          },
        },
        async rewrites() {
          return {
            beforeFiles: adminPath === "admin" ? [] : [
              { source: `/${adminPath}`, destination: "/admin" },
              { source: `/${adminPath}/:path*`, destination: "/admin/:path*" },
            ],
            afterFiles: [
              {
                source: "/((?!api/).*)\\.(ico|png|jpg|jpeg|svg|css|js|map)",
                destination: "/api/404",
              },
              {
                source: "/manifest.json",
                destination: "/manifest.webmanifest",
              },
            ],
            fallback: [],
          };
        },
        // Payload adds an X-Powered-By header naming itself and Next.js; with this off neither does
        poweredByHeader: false,
        productionBrowserSourceMaps: allowSourceMaps,
        output: "standalone",
        // Next 16.4+ writes an AGENTS.md into the project on every `next dev` unless this is off
        agentRules: false,
        // The cache of what the shop has read from the database: Next.js's own file cache, or Redis when REDIS_URL is
        // set where the shop runs (see the file). It is named here always, because this setting is fixed when the
        // shop is compiled and REDIS_URL is only known where it runs.
        cacheHandler: path.join(dirname, "src/amerta/core/cache-handler.cjs"),
        // In development the shop can be opened at another address than localhost (NEXT_PUBLIC_SERVER_URL, when
        // the dev server is shown through a tunnel). Next only serves its development files to addresses named here.
        allowedDevOrigins: [new URL(url).hostname],
        typescript: {
          ignoreBuildErrors: isProdBuild,
        },
        serverExternalPackages: ["mongodb", "mongoose", "pg", "mysql2", "better-sqlite3", "sqlite3", "nodemailer", "nunjucks"],
        outputFileTracingRoot: workspaceRoot,
        turbopack: { root: workspaceRoot },
        experimental: {
          serverActions: {
            bodySizeLimit: "5mb",
          },
          serverSourceMaps: allowSourceMaps,
          optimizePackageImports: ["lucide-react"]
        },
        env: {
          ROOT_DIR: path.resolve(dirname),
          DEFAULT_LOCALE: defaultLocale,
          ADMIN_LANGUAGE: adminLanguage,
          PAYLOAD_ADMIN_ROUTE: "/" + adminPath,
          // @todo remove in 4.0 - will behave like this by default in 4.0
          PAYLOAD_DO_NOT_SANITIZE_LOCALIZED_PROPERTY: "true",
        },
        images: {
          // Pictures are shown as they were uploaded, straight from where they are stored: the shop does not
          // resize them (uploads are limited to 1.5 MB, so choosing the size is the uploader's job)
          unoptimized: true,
          qualities: [75, 100],
          //   domains: [host, "localhost"],
          remotePatterns: [
            {
              protocol: "https",
              hostname: "placehold.co",
            },
            {
              protocol: "https",
              hostname: "images.unsplash.com",
            },
            {
              protocol: "https",
              hostname: "ersalia.com",
            },
            {
              protocol: "http",
              hostname: "*.bstatic.com",
            },
            {
              protocol: "https",
              hostname: "*.bstatic.com",
            },
            {
              protocol: "https",
              hostname: "*.agoda.net",
            },
            {
              protocol: "http",
              hostname: "*.agoda.net",
            },
            {
              protocol: "https",
              hostname: "*.pexels.com",
            },
            {
              protocol: "http",
              hostname: "*.pexels.com",
            },
            {
              protocol: "https",
              hostname: host,
            },
            {
              protocol: "http",
              hostname: host,
            },
            {
              protocol: "https",
              hostname: "localhost",
            },
            {
              protocol: "http",
              hostname: "localhost",
            },
            {
              protocol: "https",
              hostname: "127.0.0.1",
            },
            {
              protocol: "http",
              hostname: "127.0.0.1",
            },
          ],
        },
      },
      { devBundleServerPackages: false },
    ),
  );

  // Payload asks every page for the colour-scheme hint its admin uses (Accept-CH, Critical-CH and Vary): only the
  // admin's pages ask now, so the storefront's answers do not tell what the shop is built with
  const payloadHeaders = config.headers;
  config.headers = async () =>
    (await payloadHeaders()).map((rule) =>
      rule.source === "/:path*" && rule.headers.some((header) => header.key === "Critical-CH") ? { ...rule, source: `/${adminPath}/:path*` } : rule,
    );

  return config;
};

export default nextConfig;
