import { CUSTOMER_AUTH_TOKEN } from "@/amerta/constants";
import { DEFAULT_LOCALE, LocaleCode, LOCALES } from "@/amerta/localization/locales";
import { getURL } from "@/amerta/utilities/getURL";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const sendResponse = (type: string, request: NextRequest, url: URL, search) => {
  let response: NextResponse | null = null;

  switch (type) {
    case "redirect":
      url.search = search;
      response = NextResponse.redirect(url!);
      break;
    case "rewrite":
      url.search = search;
      response = NextResponse.rewrite(url!);
      break;
    case "next":
    default:
      response = NextResponse.next();
  }

  const host = request.headers.get("host") || "";
  const subdomain = host.split(".")[0];

  //! We will pass these headers for us to match the store if needed in the future
  response.headers.set("x-url", request.nextUrl.pathname);
  response.headers.set("x-domain", host);
  response.headers.set("x-subdomain", subdomain!);

  return response;
};

const trimSlashes = (str: string) => str.replace(/^\/+|\/+$/g, "");

// ---------------------------------------------------------------- redirects saved in the admin (Settings > Redirects)

type RedirectTable = Record<string, { to: string; permanent: boolean }>;
/** How long the table is kept before it is read again; a save in the admin makes it read again at once. */
const REDIRECTS_FOR = 60_000;
const kept = globalThis as unknown as { __amertaRedirects?: { table: RedirectTable; at: number; reading?: Promise<void> }; __amertaRedirectsChanged?: number };

/** The same as redirectPath in src/amerta/config.ts: the path only, from the root, without a closing slash, in small letters. */
const redirectPath = (path: string) => {
  let clean = path;
  try {
    clean = decodeURI(path);
  } catch {
    /* kept as written */
  }
  return (("/" + clean.replace(/^\/+/, "")).replace(/\/+$/, "") || "/").toLowerCase();
};

async function redirectTable(): Promise<RedirectTable> {
  const now = Date.now();
  const current = kept.__amertaRedirects;
  const fresh = current && now - current.at < REDIRECTS_FOR && !((kept.__amertaRedirectsChanged || 0) > current.at);
  if (fresh) return current.table;
  if (!current?.reading) {
    const reading = (async () => {
      try {
        // The shop asks itself, past Cloudflare; a slow answer leaves the table it had
        const response = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/redirects/table`, { cache: "no-store", signal: AbortSignal.timeout(1500) });
        if (response.ok) kept.__amertaRedirects = { table: (await response.json()) as RedirectTable, at: Date.now() };
      } catch {
        if (kept.__amertaRedirects) kept.__amertaRedirects.at = Date.now();
      } finally {
        if (kept.__amertaRedirects) delete kept.__amertaRedirects.reading;
      }
    })();
    kept.__amertaRedirects = { table: current?.table || {}, at: current?.at || 0, reading };
  }
  // The first visit after a start waits for the table; later ones use the one they have while it is read again
  if (!current) await kept.__amertaRedirects!.reading;
  return kept.__amertaRedirects?.table || {};
}

/** Where a saved redirect sends this address, if one does. An address with a language in front matches without it too. */
async function findRedirect(request: NextRequest): Promise<NextResponse | null> {
  const table = await redirectTable();
  if (!Object.keys(table).length) return null;
  const path = redirectPath(request.nextUrl.pathname);
  const language = LOCALES.find((locale) => path === `/${locale.code}` || path.startsWith(`/${locale.code}/`))?.code;
  const bare = language ? path.slice(language.length + 1) || "/" : path;
  const found = table[path] || (language ? table[bare] : undefined);
  if (!found) return null;
  const internal = found.to.startsWith("/");
  const prefix = internal && language && language !== DEFAULT_LOCALE && !table[path] ? `/${language}` : "";
  const target = new URL(internal ? prefix + found.to : found.to, request.url);
  if (internal && !target.search) target.search = request.nextUrl.search;
  return NextResponse.redirect(target, found.permanent ? 301 : 302);
}

export async function proxy(request: NextRequest) {
  const ADMIN_PATH = trimSlashes(process.env.PAYLOAD_ADMIN_ROUTE || "admin");
  const { pathname, search } = request.nextUrl;
  // A shop whose admin has an address of its own (see next.config.js): /admin is a missing page like any other
  if (ADMIN_PATH !== "admin" && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
    return NextResponse.rewrite(new URL(`/${DEFAULT_LOCALE}/__missing__`, request.url));
  }
  if (pathname.startsWith(`/${ADMIN_PATH}`)) {
    // Admin language: until a staff member picks one (their account → Language, kept in Payload's payload-lng
    // cookie), the admin is in the site's chosen language (ADMIN_LANGUAGE), not whatever the browser asks for
    const adminLanguage = process.env.ADMIN_LANGUAGE === "ar" ? "ar" : "en";
    const languageCookie = request.cookies.get("payload-lng")?.value;
    const next = () => {
      if (languageCookie) return NextResponse.next();
      const headers = new Headers(request.headers);
      headers.set("cookie", [request.headers.get("cookie"), `payload-lng=${adminLanguage}`].filter(Boolean).join("; "));
      const response = NextResponse.next({ request: { headers } });
      response.cookies.set("payload-lng", adminLanguage, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
      return response;
    };
    const publicAdminRoutes = [`/${ADMIN_PATH}/login`, `/${ADMIN_PATH}/logout`, `/${ADMIN_PATH}/forgot`, `/${ADMIN_PATH}/create-first-user`, `/${ADMIN_PATH}/reset/`];

    if (publicAdminRoutes.includes(pathname)) {
      return next();
    }

    const token = request.cookies.get("payload-token")?.value;

    if (!token) {
      const loginUrl = new URL(`/${ADMIN_PATH}/login`, request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // try {
    //   const collection = getPayloadCollection(token);

    //   if (collection !== "users") {
    //     const response = NextResponse.redirect(new URL(`/${ADMIN_PATH}/login`, request.url));
    //     response.cookies.delete("payload-token");
    //     return response;
    //   }
    // } catch(e) {
    //   const response = NextResponse.redirect(new URL(`/${ADMIN_PATH}/login`, request.url));
    //   response.cookies.delete("payload-token");
    //   return response;
    // }
    return next();
  }

  const redirected = await findRedirect(request);
  if (redirected) return redirected;

  const pathnameIsMissingLocale = LOCALES.every((locale) => !pathname.startsWith(`/${locale.code}/`) && pathname !== `/${locale.code}`);

  let currentLocale = DEFAULT_LOCALE;
  if (!pathnameIsMissingLocale) {
    currentLocale = pathname.split("/")[1] as LocaleCode;
  }

  const isAccountPage = pathname.match(new RegExp(`^(/(${LOCALES.map((l) => l.code).join("|")}))?/account(/.*)?$`));
  if (isAccountPage) {
    const token = request.cookies.get(CUSTOMER_AUTH_TOKEN)?.value;

    if (!token) {
      const loginUrl = new URL(getURL(`/login`, currentLocale), request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return sendResponse("redirect", request, loginUrl, search);
    }

    try {
      const collection = getPayloadCollection(token);

      if (collection !== "customers") {
        const loginUrl = new URL(getURL(`/login`, currentLocale), request.url);
        loginUrl.searchParams.set("redirect", pathname);
        return sendResponse("redirect", request, loginUrl, search);
      }
    } catch {
      return sendResponse("redirect", request, new URL(getURL(`/login`, currentLocale), request.url), search);
    }
  }

  if (pathnameIsMissingLocale) {
    return sendResponse("rewrite", request, new URL(`/${DEFAULT_LOCALE}${pathname === "/" ? "" : pathname}`, request.url), search);
  } else {
    return sendResponse("next", request, new URL(request.url), search);
  }
}

export const config = {
  matcher: ["/((?!api|_next/static|next|_next/image|assets|favicon.ico|sitemap.xml|robots.txt|indexnow.txt|manifest.webmanifest|manifest.json|\\.well-known|mcp).*)", "/:locale/account/:path*", "/account/:path*"],
};

function getPayloadCollection(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    let base64 = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const pad = base64.length % 4;
    if (pad) {
      base64 += "=".repeat(4 - pad);
    }

    const jsonPayload = atob(base64);
    const parsed = JSON.parse(jsonPayload);

    return parsed.collection || null;
  } catch {
    return null;
  }
}
