"use client";

import React, { useMemo } from "react";
import { useField, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import { AlertTriangle, BellRing, CircleDot, CreditCard, Link2, Mail, ShoppingBag, ShoppingCart, StickyNote } from "lucide-react";

type Entry = { at: string; key?: string; values?: Record<string, string | number>; event?: string; by?: string; kind?: string; noteKey?: string; noteValues?: Record<string, string | number>; note?: string };

const ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  placed: ShoppingBag,
  status: CircleDot,
  payment: CreditCard,
  email: Mail,
  reminder: BellRing,
  claimed: Link2,
  cart: ShoppingCart,
  note: StickyNote,
  error: AlertTriangle,
};

const when = (iso: string, language: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString(language, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** The Activity timeline of an order or a cart: newest first, read-only. */
export const ActivityField: React.FC<{ path: string; field?: { label?: any; admin?: { description?: any } } }> = ({ path, field }) => {
  const { value } = useField<Entry[] | null>({ path });
  const { t, i18n } = useTranslation();
  // "@key" is a dictionary key (a status name, "Customer"); anything else is shown as written (a name, an address)
  const word = (value: unknown) => (typeof value === "string" && value.startsWith("@") ? String(t(adminKey(value.slice(1) as any))) : String(value ?? ""));
  const words = (values?: Record<string, string | number>) => (values ? Object.fromEntries(Object.entries(values).map(([k, v]) => [k, word(v)])) : undefined);
  const text = (key?: string, values?: Record<string, string | number>, fallback?: string) => (key ? String(t(adminKey(key as any), words(values) as any)) : fallback || "");
  const entries = useMemo(() => (Array.isArray(value) ? [...value].reverse() : []), [value]);
  const description = typeof field?.admin?.description === "string" ? field.admin.description : null;

  return (
    <div className="field-type" style={{ marginBottom: "var(--base)" }}>
      {description ? <div className="field-description" style={{ marginBottom: "calc(var(--base) * 0.75)" }}>{description}</div> : null}
      {entries.length === 0 ? (
        <div style={{ padding: "calc(var(--base) * 0.75)", border: "1px solid var(--theme-elevation-150)", borderRadius: 4, color: "var(--theme-elevation-500)" }}>{t(adminKey("activity_empty"))}</div>
      ) : (
        <ol style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--theme-elevation-150)", borderRadius: 4 }}>
          {entries.map((entry, i) => {
            const Icon = ICONS[entry.kind || ""] || CircleDot;
            const failed = entry.kind === "error";
            return (
              <li key={`${entry.at}-${i}`} style={{ display: "flex", gap: 12, padding: "10px 14px", borderTop: i ? "1px solid var(--theme-elevation-100)" : "none", alignItems: "flex-start" }}>
                <span style={{ marginTop: 2, color: failed ? "var(--theme-error-500)" : "var(--theme-elevation-500)", flex: "none" }}>
                  <Icon size={16} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: failed ? "var(--theme-error-500)" : "var(--theme-text)" }}>{text(entry.key, entry.values, entry.event)}</div>
                  {entry.noteKey || entry.note ? (
                    <div style={{ marginTop: 2, fontSize: 12, color: "var(--theme-elevation-500)", wordBreak: "break-word" }}>{[text(entry.noteKey, entry.noteValues), entry.note].filter(Boolean).join(" · ")}</div>
                  ) : null}
                </div>
                <div style={{ textAlign: "end", fontSize: 12, color: "var(--theme-elevation-500)", flex: "none", whiteSpace: "nowrap" }}>
                  <div>{when(entry.at, i18n.language)}</div>
                  {entry.by ? <div>{word(entry.by)}</div> : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
