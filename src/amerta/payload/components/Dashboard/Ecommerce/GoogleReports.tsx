"use client";

import React, { useEffect, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import styles from "./index.module.scss";
import { Change, formatNumber } from "./Dashboard";

type Card = { value: number; previous: number };
type Row = { key: string; clicks: number; impressions: number; position: number };
type Report = {
  configured: boolean;
  hint?: string;
  analytics: null | { error: string } | { totals: Record<"sessions" | "users" | "views" | "engagementRate", Card>; daily: any[]; topPages: { page: string; views: number; sessions: number }[]; channels: { channel: string; sessions: number }[] };
  search: null | { error: string } | { totals: Record<"clicks" | "impressions" | "ctr" | "position", Card>; daily: any[]; topQueries: Row[]; topPages: Row[] };
};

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
 * Drawn with the dashboard's own cards: a row of figures joined to the chart under it, then two lists.
 */
export const GoogleReports: React.FC<{ days: 7 | 30 | 90 }> = ({ days }) => {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);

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
  // A key is saved but Google shows it nothing of this store yet: say what to do, once
  if (!analytics && !search)
    return report.hint ? (
      <>
        <div className={styles.sectionHeader}>
          <h2 className={styles.title}>Visits</h2>
          <span className={styles.sectionNote}>Google</span>
        </div>
        <div className={styles.statCard}>{report.hint}</div>
      </>
    ) : null;

  return (
    <>
      {analytics && (
        <>
          <div className={styles.sectionHeader}>
            <h2 className={styles.title}>Visits</h2>
            <span className={styles.sectionNote}>Google Analytics, last {days} days</span>
          </div>
          {"error" in analytics ? (
            <div className={styles.statCard}>{analytics.error}</div>
          ) : (
            <>
              <div className={styles.statsGrid}>
                <Figure title="Sessions" value={formatNumber(analytics.totals.sessions.value)} card={analytics.totals.sessions} loading={loading} />
                <Figure title="Visitors" value={formatNumber(analytics.totals.users.value)} card={analytics.totals.users} loading={loading} />
                <Figure title="Page Views" value={formatNumber(analytics.totals.views.value)} card={analytics.totals.views} loading={loading} />
                <Figure title="Engagement Rate" value={percent(analytics.totals.engagementRate.value)} card={analytics.totals.engagementRate} loading={loading} />
              </div>
              <Chart data={analytics.daily} dataKey="sessions" label="Sessions" />
              <div className={styles.secondaryGrid}>
                <List title="Most Viewed Pages" head={["Views"]} rows={analytics.topPages.map((row) => [row.page, formatNumber(row.views)])} />
                <List title="Where Visits Come From" head={["Sessions"]} rows={analytics.channels.map((row) => [row.channel, formatNumber(row.sessions)])} />
              </div>
            </>
          )}
        </>
      )}

      {search && (
        <>
          <div className={styles.sectionHeader}>
            <h2 className={styles.title}>Google Search</h2>
            <span className={styles.sectionNote}>Search Console, last {days} days</span>
          </div>
          {"error" in search ? (
            <div className={styles.statCard}>{search.error}</div>
          ) : (
            <>
              <div className={styles.statsGrid}>
                <Figure title="Clicks" value={formatNumber(search.totals.clicks.value)} card={search.totals.clicks} loading={loading} />
                <Figure title="Impressions" value={formatNumber(search.totals.impressions.value)} card={search.totals.impressions} loading={loading} />
                <Figure title="Click-through Rate" value={percent(search.totals.ctr.value)} card={search.totals.ctr} loading={loading} />
                <Figure title="Average Position" value={search.totals.position.value.toFixed(1)} card={search.totals.position} lowerIsBetter loading={loading} />
              </div>
              <Chart data={search.daily} dataKey="clicks" label="Clicks" />
              <div className={styles.secondaryGrid}>
                <List title="Top Searches" head={["Clicks", "Impr."]} rows={search.topQueries.map((row) => [row.key, formatNumber(row.clicks), formatNumber(row.impressions)])} />
                <List title="Top Pages in Google" head={["Clicks", "Impr."]} rows={search.topPages.map((row) => [path(row.key), formatNumber(row.clicks), formatNumber(row.impressions)])} />
              </div>
            </>
          )}
        </>
      )}
    </>
  );
};

const Figure: React.FC<{ title: string; value: string; card: Card; lowerIsBetter?: boolean; loading: boolean }> = ({ title, value, card, lowerIsBetter, loading }) => (
  <div className={styles.statCard}>
    <div className={styles.cardHeader}>
      <span className={styles.cardTitle}>{title}</span>
    </div>
    <div className={styles.cardValue}>
      {loading ? <Loader2 className={styles.spinner} /> : value}
      {!loading && <Change now={card.value} before={card.previous} lowerIsBetter={lowerIsBetter} />}
    </div>
  </div>
);

const Chart: React.FC<{ data: any[]; dataKey: string; label: string }> = ({ data, dataKey, label }) => (
  <div className={styles.chartContainer}>
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={data.map((row) => ({ ...row, date: day(row.date) }))} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`google-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1} />
            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E1E3E5" />
        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: "#6D7175", fontSize: 12 }} dy={10} minTickGap={30} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: "#6D7175", fontSize: 12 }} allowDecimals={false} />
        <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }} />
        <Line type="monotone" dataKey={`prev_${dataKey}`} stroke="#8C9196" strokeWidth={1.5} strokeDasharray="2 4" dot={false} activeDot={false} name="Period before" />
        <Area type="monotone" dataKey={dataKey} stroke="#3b82f6" fill={`url(#google-${dataKey})`} strokeWidth={2} activeDot={{ r: 6, strokeWidth: 0 }} name={label} />
      </ComposedChart>
    </ResponsiveContainer>
    <div className={styles.chartLegend}>
      <div className={styles.legendItem}>
        <span className={styles.dot} style={{ background: "#3b82f6" }}></span>
        {label}
      </div>
      <div className={styles.legendItem}>
        <span className={`${styles.dot} ${styles.dotPrevious}`}></span>
        Period before
      </div>
    </div>
  </div>
);

/** A card with rows like Top Selling Products: the name on the left, its figures on the right. */
const List: React.FC<{ title: string; head: string[]; rows: string[][] }> = ({ title, head, rows }) => (
  <div className={styles.statCard}>
    <div className={styles.cardHeader}>
      <span className={styles.cardTitle}>{title}</span>
      <span className={styles.listHead}>{head.join(" / ")}</span>
    </div>
    <div className={styles.productList}>
      {rows.length === 0 ? (
        <div className={styles.emptyState}>Nothing in this period</div>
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
              <span className={styles.productRevenue}>{row.slice(1).join(" / ")}</span>
            </div>
          </div>
        ))
      )}
    </div>
  </div>
);
