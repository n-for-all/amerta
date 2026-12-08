"use client";

import React, { useEffect, useState } from "react";
import styles from "./index.module.scss";
import { Kpi, TrendChart, formatNumber } from "./Dashboard";

type Card = { value: number; previous: number };
type Report = {
  configured: boolean;
  analytics: null | { error: string } | { totals: Record<"sessions" | "users" | "views" | "engagementRate", Card>; daily: any[]; topPages: { page: string; views: number; sessions: number }[]; channels: { channel: string; sessions: number }[] };
  search: null | { error: string } | { totals: Record<"clicks" | "impressions" | "ctr" | "position", Card>; daily: any[]; topQueries: Row[]; topPages: Row[] };
};
type Row = { key: string; clicks: number; impressions: number; position: number };

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
const day = (value: string) => new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const path = (address: string) => {
  try {
    return new URL(address).pathname || address;
  } catch {
    return address;
  }
};

/**
 * Google Analytics visits and Google Search results, read with the service account key saved in Settings → Google.
 * Shows nothing at all until a key is saved; each part shows only when its property is filled in.
 */
export const GoogleReports: React.FC<{ days: 7 | 30 | 90 }> = ({ days }) => {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchMetric, setSearchMetric] = useState<"clicks" | "impressions">("clicks");

  useEffect(() => {
    let stale = false;
    setLoading(true);
    fetch(`/api/globals/settings/google-report?days=${days}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => !stale && setReport(json))
      .catch(() => !stale && setReport(null))
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
    };
  }, [days]);

  if (!report?.configured) return null;
  const { analytics, search } = report;
  if (!analytics && !search) return null;
  const spark = (rows: any[], key: string) => rows.map((row) => ({ v: Number(row[key]) || 0 }));

  return (
    <>
      {analytics && (
        <section className={styles.googleSection}>
          <h3 className={styles.sectionTitle}>
            Visits <span>Google Analytics</span>
          </h3>
          {"error" in analytics ? (
            <p className={styles.googleError}>{analytics.error}</p>
          ) : (
            <>
              <div className={styles.kpis}>
                <Kpi title="Sessions" value={formatNumber(analytics.totals.sessions.value)} now={analytics.totals.sessions.value} before={analytics.totals.sessions.previous} series={spark(analytics.daily, "sessions")} loading={loading} />
                <Kpi title="Visitors" value={formatNumber(analytics.totals.users.value)} now={analytics.totals.users.value} before={analytics.totals.users.previous} series={spark(analytics.daily, "users")} loading={loading} />
                <Kpi title="Page views" value={formatNumber(analytics.totals.views.value)} now={analytics.totals.views.value} before={analytics.totals.views.previous} series={spark(analytics.daily, "views")} loading={loading} />
                <Kpi title="Engagement rate" value={percent(analytics.totals.engagementRate.value)} now={analytics.totals.engagementRate.value} before={analytics.totals.engagementRate.previous} loading={loading} />
              </div>
              <div className={styles.mainGrid}>
                <section className={styles.card}>
                  <h3 className={styles.cardTitle}>Sessions over time</h3>
                  <TrendChart data={analytics.daily.map((row) => ({ ...row, date: day(row.date) }))} dataKey="sessions" label="Sessions" previousLabel="Period before" format={formatNumber} height={180} />
                </section>
                <section className={styles.card}>
                  <h3 className={styles.cardTitle}>Where visits come from</h3>
                  <Table head={["Channel", "Sessions"]} rows={analytics.channels.map((row) => [row.channel, formatNumber(row.sessions)])} empty="No visits in this period" />
                </section>
              </div>
              <section className={styles.card}>
                <h3 className={styles.cardTitle}>Most viewed pages</h3>
                <Table head={["Page", "Views", "Sessions"]} rows={analytics.topPages.map((row) => [row.page, formatNumber(row.views), formatNumber(row.sessions)])} empty="No page views in this period" />
              </section>
            </>
          )}
        </section>
      )}

      {search && (
        <section className={styles.googleSection}>
          <h3 className={styles.sectionTitle}>
            Google Search <span>Search Console</span>
          </h3>
          {"error" in search ? (
            <p className={styles.googleError}>{search.error}</p>
          ) : (
            <>
              <div className={styles.kpis}>
                <Kpi title="Clicks" value={formatNumber(search.totals.clicks.value)} now={search.totals.clicks.value} before={search.totals.clicks.previous} series={spark(search.daily, "clicks")} loading={loading} />
                <Kpi title="Impressions" value={formatNumber(search.totals.impressions.value)} now={search.totals.impressions.value} before={search.totals.impressions.previous} series={spark(search.daily, "impressions")} loading={loading} />
                <Kpi title="Click-through rate" value={percent(search.totals.ctr.value)} now={search.totals.ctr.value} before={search.totals.ctr.previous} loading={loading} />
                <Kpi title="Average position" value={search.totals.position.value.toFixed(1)} now={search.totals.position.value} before={search.totals.position.previous} lowerIsBetter loading={loading} />
              </div>
              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <h3 className={styles.cardTitle}>{searchMetric === "clicks" ? "Clicks" : "Impressions"} over time</h3>
                  <div className={styles.segmented}>
                    {(["clicks", "impressions"] as const).map((metric) => (
                      <button type="button" key={metric} className={searchMetric === metric ? styles.segmentActive : ""} onClick={() => setSearchMetric(metric)}>
                        {metric === "clicks" ? "Clicks" : "Impressions"}
                      </button>
                    ))}
                  </div>
                </div>
                <TrendChart data={search.daily.map((row) => ({ ...row, date: day(row.date) }))} dataKey={searchMetric} label={searchMetric === "clicks" ? "Clicks" : "Impressions"} previousLabel="Period before" format={formatNumber} height={180} />
              </section>
              <div className={styles.secondaryGrid}>
                <section className={styles.card}>
                  <h3 className={styles.cardTitle}>Top searches</h3>
                  <Table head={["Search", "Clicks", "Impr.", "Pos."]} rows={search.topQueries.map((row) => [row.key, formatNumber(row.clicks), formatNumber(row.impressions), row.position.toFixed(1)])} empty="No searches in this period" />
                </section>
                <section className={styles.card}>
                  <h3 className={styles.cardTitle}>Top pages in Google</h3>
                  <Table head={["Page", "Clicks", "Impr."]} rows={search.topPages.map((row) => [path(row.key), formatNumber(row.clicks), formatNumber(row.impressions)])} empty="No pages in this period" />
                </section>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
};

const Table: React.FC<{ head: string[]; rows: string[][]; empty: string }> = ({ head, rows, empty }) =>
  rows.length === 0 ? (
    <p className={styles.empty}>{empty}</p>
  ) : (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {head.map((title) => (
              <th key={title}>{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} title={j === 0 ? cell : undefined}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
