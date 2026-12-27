"use client";

// The admin's quick search, in the manner of Cloudflare's: ⌘K / Ctrl+K anywhere, or the box at the top of the menu.
// What it finds comes from /api/admin-search (src/amerta/core/utilities/admin-search-handler.ts), which reads the
// admin's own config, so nothing here needs changing when something is added.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useConfig, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import { AppWindow, ArrowDown, ArrowUp, BookOpen, CornerDownLeft, ExternalLink, FileText, Folder, Image, LayoutGrid, ListChecks, Mail, Package, Search, ShoppingCart, SlidersHorizontal, Store, User } from "lucide-react";

type Hit = { group: string; label: string; detail?: string; url: string; tab?: string; field?: string; external?: boolean; collection?: string; kind?: string };

const OPEN = "amerta:admin-search";
const mac = () => typeof navigator !== "undefined" && /mac/i.test(navigator.platform);

/** Once the page is there, opens the tab that holds the setting and scrolls to the field. */
function reach(tab?: string, field?: string) {
  if (!tab && !field) return;
  let tries = 0;
  const look = () => {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>(".tabs-field__tab-button"));
    const button = tab ? buttons.find((each) => each.textContent?.trim() === tab) : undefined;
    if (tab && !button) {
      if (tries++ < 40) setTimeout(look, 150);
      return;
    }
    if (button && !button.classList.contains("tabs-field__tab-button--active")) button.click();
    if (!field) return;
    setTimeout(() => {
      const target = document.getElementById(`field-${field.replace(/\./g, "__")}`) || document.querySelector(`[id^="field-${field.split(".").pop()}"]`);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      (target?.querySelector("input, textarea, select, button") as HTMLElement | null)?.focus({ preventScroll: true });
    }, 200);
  };
  look();
}

const iconFor = (hit: Hit) => {
  if (hit.external) return BookOpen;
  if (hit.kind === "settings") return SlidersHorizontal;
  if (hit.kind === "sections") return LayoutGrid;
  if (hit.kind === "apps") return AppWindow;
  if (hit.kind === "pages") return FileText;
  if (hit.collection === "products") return Package;
  if (hit.collection === "orders") return ShoppingCart;
  if (hit.collection === "customers" || hit.collection === "users") return User;
  if (hit.collection === "collections" || hit.collection === "categories") return Folder;
  if (hit.collection === "media" || hit.collection === "product-media") return Image;
  if (hit.collection?.includes("email")) return Mail;
  return FileText;
};

export const AdminSearchProvider: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((now) => !now);
      }
    };
    const ask = () => setOpen(true);
    window.addEventListener("keydown", key);
    window.addEventListener(OPEN, ask);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener(OPEN, ask);
    };
  }, []);
  return (
    <>
      {children}
      {open && <Palette close={() => setOpen(false)} />}
    </>
  );
};

function Palette({ close }: { close: () => void }) {
  const { config } = useConfig();
  const { t } = useTranslation();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Hit[] | null>(null);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const api = config.routes.api;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`${api}/admin-search?q=${encodeURIComponent(query)}`, { credentials: "include", signal: controller.signal });
        const data = await response.json();
        setResults(Array.isArray(data.results) ? data.results : []);
        setActive(0);
      } catch {
        /* a newer search replaced this one */
      }
    }, query ? 180 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, api]);

  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = useCallback(
    (hit: Hit) => {
      close();
      if (hit.external) {
        window.open(hit.url, "_blank", "noopener");
        return;
      }
      router.push(hit.url);
      reach(hit.tab, hit.field);
    },
    [close, router],
  );

  const keys = (event: React.KeyboardEvent) => {
    const count = results?.length || 0;
    if (event.key === "Escape") close();
    else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, count - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && results?.[active]) {
      event.preventDefault();
      go(results[active]!);
    }
  };

  const groups = useMemo(() => {
    const order: string[] = [];
    for (const hit of results || []) if (!order.includes(hit.group)) order.push(hit.group);
    return order;
  }, [results]);

  let index = -1;
  return (
    <div onMouseDown={(event) => event.target === event.currentTarget && close()} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.45)", display: "flex", justifyContent: "center", alignItems: "flex-start", paddingTop: "12vh", paddingInline: 16 }}>
      <div role="dialog" aria-label={t(adminKey("common_searchAdmin"))} onKeyDown={keys} style={{ width: "100%", maxWidth: 620, background: "var(--theme-elevation-0)", color: "var(--theme-text)", border: "1px solid var(--theme-elevation-150)", borderRadius: "var(--style-radius-m)", boxShadow: "0 20px 50px rgba(0,0,0,0.25)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 16px", borderBottom: "1px solid var(--theme-elevation-100)" }}>
          <Search size={16} style={{ opacity: 0.5, flexShrink: 0 }} aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(adminKey("search_placeholder"))}
            aria-label={t(adminKey("common_search"))}
            style={{ flex: 1, height: 52, border: 0, outline: "none", background: "transparent", color: "inherit", fontSize: 15 }}
          />
          <kbd style={{ fontSize: 11, opacity: 0.6, border: "1px solid var(--theme-elevation-150)", borderRadius: "var(--style-radius-s)", padding: "1px 6px" }}>Esc</kbd>
        </div>
        <div ref={list} role="listbox" style={{ maxHeight: "60vh", overflowY: "auto", padding: 8 }}>
          {results === null && <p style={{ padding: "24px 12px", textAlign: "center", opacity: 0.6, margin: 0 }}>{t(adminKey("search_searching"))}</p>}
          {results && !results.length && <p style={{ padding: "24px 12px", textAlign: "center", opacity: 0.6, margin: 0 }}>{t(adminKey("search_nothingMatches"), { query: query.trim() })}</p>}
          {groups.map((group) => (
            <div key={group}>
              <p style={{ margin: 0, padding: "10px 12px 4px", fontSize: 12, fontWeight: 600, opacity: 0.55 }}>{group}</p>
              {(results || [])
                .filter((hit) => hit.group === group)
                .map((hit) => {
                  index += 1;
                  const at = index;
                  const Icon = iconFor(hit);
                  const chosen = at === active;
                  return (
                    <button
                      key={`${hit.url}|${hit.tab || ""}|${hit.field || ""}|${hit.label}`}
                      type="button"
                      role="option"
                      aria-selected={chosen}
                      data-index={at}
                      onMouseMove={() => setActive(at)}
                      onClick={() => go(hit)}
                      style={{ display: "flex", width: "100%", alignItems: "center", gap: 12, padding: "8px 12px", border: 0, borderRadius: "var(--style-radius-s)", cursor: "pointer", textAlign: "start", color: "inherit", background: chosen ? "var(--theme-elevation-100)" : "transparent" }}
                    >
                      <Icon size={16} style={{ opacity: 0.5, flexShrink: 0 }} aria-hidden />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{hit.label}</span>
                        {hit.detail && <span style={{ display: "block", fontSize: 12, opacity: 0.6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{hit.detail}</span>}
                      </span>
                      {hit.external ? <ExternalLink size={14} style={{ opacity: 0.5, flexShrink: 0 }} aria-hidden /> : chosen ? <CornerDownLeft size={14} style={{ opacity: 0.5, flexShrink: 0 }} aria-hidden /> : null}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "8px 16px", borderTop: "1px solid var(--theme-elevation-100)", fontSize: 12, opacity: 0.6 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <ArrowUp size={12} aria-hidden />
            <ArrowDown size={12} aria-hidden />
            {t(adminKey("search_toMove"))}
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <CornerDownLeft size={12} aria-hidden />
            {t(adminKey("search_toOpen"))}
          </span>
          <span style={{ marginInlineStart: "auto" }}>{t(adminKey("search_opensSearch"), { shortcut: mac() ? "⌘K" : "Ctrl K" })}</span>
        </div>
      </div>
    </div>
  );
}

/** In the header, beside the language: drawn like Payload's own language button, and opens the search. */
export const AdminSearchButton: React.FC = () => {
  const { t } = useTranslation();
  const [shortcut, setShortcut] = useState("Ctrl K");
  useEffect(() => setShortcut(mac() ? "⌘K" : "Ctrl K"), []);
  return (
    <button
      type="button"
      aria-label={t(adminKey("common_searchAdmin"))}
      onClick={() => window.dispatchEvent(new Event(OPEN))}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "calc(var(--base) * 0.3)",
        height: "calc(var(--base) * 1.2)",
        paddingInline: "calc(var(--base) * 0.4)",
        border: 0,
        borderRadius: "var(--style-radius-s)",
        background: "var(--theme-elevation-100)",
        color: "var(--theme-elevation-500)",
        cursor: "pointer",
        fontSize: "1rem",
        whiteSpace: "nowrap",
      }}
    >
      <Search size={14} aria-hidden />
      <span>{t(adminKey("common_search"))}</span>
      <span style={{ fontWeight: 600, color: "var(--theme-elevation-800)" }}>{shortcut}</span>
    </button>
  );
};

/** In the header, beside the search: opens the shop's front in a new tab. */
export const VisitStoreButton: React.FC = () => {
  const { config } = useConfig();
  const { t } = useTranslation();
  return (
    <a
      href={`${config.serverURL || ""}/`}
      target="_blank"
      rel="noopener noreferrer"
      title={t(adminKey("common_visitStoreTitle"))}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "calc(var(--base) * 0.3)",
        height: "calc(var(--base) * 1.2)",
        paddingInline: "calc(var(--base) * 0.4)",
        borderRadius: "var(--style-radius-s)",
        background: "var(--theme-elevation-100)",
        color: "var(--theme-elevation-800)",
        fontSize: "1rem",
        textDecoration: "none",
        whiteSpace: "nowrap",
      }}
    >
      <Store size={14} aria-hidden />
      <span>{t(adminKey("common_visitStore"))}</span>
    </a>
  );
};

/** In the header, beside Visit store: opens the "Set up your store" wizard at any time. */
export const SetupButton: React.FC = () => {
  const { t } = useTranslation();
  return (
  <button
    type="button"
    title={t(adminKey("onboarding_title"))}
    aria-label={t(adminKey("onboarding_title"))}
    onClick={() => window.dispatchEvent(new Event("amerta:setup"))}
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: "calc(var(--base) * 1.2)",
      height: "calc(var(--base) * 1.2)",
      border: 0,
      borderRadius: "var(--style-radius-s)",
      background: "var(--theme-elevation-100)",
      color: "var(--theme-elevation-800)",
      cursor: "pointer",
    }}
  >
    <ListChecks size={15} aria-hidden />
  </button>
  );
};

export default AdminSearchButton;
