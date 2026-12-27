"use client";

import React, { useEffect, useState } from "react";
import styles from "./index.module.scss";
import { formatNumber, useAdminText } from "./Dashboard";

// Google Analytics and Search Console figures for the dashboard, read with the key saved in Settings → Google.
// They are not a dashboard of their own: the visits and search clicks go on the sales chart, the totals beside
// the sales figures (with the conversion rate they make possible), and the lists beside Top Selling Products.

type Card = { value: number; previous: number };
export type GoogleReport = {
  configured: boolean;
  analytics: null | { error: string } | { totals: Record<"sessions" | "users" | "views" | "engagementRate", Card>; daily: { date: string; sessions: number | null; prev_sessions: number }[]; topPages: { page: string; views: number }[]; channels: { channel: string; sessions: number }[] };
  search: null | { error: string } | { totals: Record<"clicks" | "impressions", Card>; daily: { date: string; clicks: number | null; prev_clicks: number }[]; topQueries: { key: string; clicks: number; impressions: number }[] };
};

/** The report for the dates the dashboard shows; null until it arrives, and when no key is saved. */
export function useGoogleReport(from: string, to: string): GoogleReport | null {
  const [report, setReport] = useState<GoogleReport | null>(null);
  useEffect(() => {
    let stale = false;
    fetch(`/api/globals/settings/google-report?from=${from}&to=${to}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => !stale && setReport(json?.configured ? json : null))
      .catch(() => !stale && setReport(null));
    return () => {
      stale = true;
    };
  }, [from, to]);
  return report;
}

/** The parts of a report that loaded, or undefined for a part that is missing or failed. */
export const visitsOf = (report: GoogleReport | null) => (report?.analytics && !("error" in report.analytics) ? report.analytics : undefined);
export const searchOf = (report: GoogleReport | null) => (report?.search && !("error" in report.search) ? report.search : undefined);

/** The chart's label of a day ("Nov 9"), as the sales figures use it. */
export const dayLabel = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year!, month! - 1, day!).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** Cards for the grid under the chart: where visits come from, the most viewed pages, the top searches. */
export const GoogleListCards: React.FC<{ report: GoogleReport | null }> = ({ report }) => {
  const { tr } = useAdminText();
  if (!report) return null;
  const visits = visitsOf(report);
  const search = searchOf(report);
  const failed = [report.analytics && "error" in report.analytics ? `Google Analytics: ${report.analytics.error}` : "", report.search && "error" in report.search ? `Search Console: ${report.search.error}` : ""].filter(Boolean);
  return (
    <>
      {visits && <List title={tr("dash_visitsFrom")} head={tr("dash_sessions")} rows={visits.channels.map((row) => [row.channel, formatNumber(row.sessions)])} />}
      {visits && <List title={tr("dash_mostViewed")} head={tr("dash_views")} rows={visits.topPages.map((row) => [row.page, formatNumber(row.views)])} />}
      {search && <List title={tr("dash_topSearches")} head={tr("dash_clicksShown")} rows={search.topQueries.map((row) => [row.key, `${formatNumber(row.clicks)} / ${formatNumber(row.impressions)}`])} />}
      {failed.length > 0 && (
        <div className={styles.statCard}>
          <div className={styles.cardHeader}>
            <span className={styles.cardTitle}>Google</span>
          </div>
          <div className={styles.productList}>
            {failed.map((line) => (
              <div key={line} className={styles.emptyState}>
                {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

/** A card with rows like Top Selling Products: the name on the left, its figure on the right. */
const List: React.FC<{ title: string; head: string; rows: string[][] }> = ({ title, head, rows }) => {
  const { tr } = useAdminText();
  return (
  <div className={styles.statCard}>
    <div className={styles.cardHeader}>
      <span className={styles.cardTitle}>{title}</span>
      <span className={styles.listHead}>{head}</span>
    </div>
    <div className={styles.productList}>
      {rows.length === 0 ? (
        <div className={styles.emptyState}>{tr("dash_nothingInPeriod")}</div>
      ) : (
        rows.map((row, index) => (
          <div key={index} className={styles.productRow}>
            <div className={styles.productInfo}>
              <span className={styles.rank}>#{index + 1}</span>
              <span className={styles.productName} title={row[0]}>
                {row[0]}
              </span>
            </div>
            <div className={styles.productStats}>
              <span className={styles.productRevenue}>{row[1]}</span>
            </div>
          </div>
        ))
      )}
    </div>
  </div>
);
};
