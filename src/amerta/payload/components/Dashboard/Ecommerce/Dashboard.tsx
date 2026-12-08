"use client";

import React, { useEffect, useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Calendar, ChevronDown, Store } from "lucide-react";
import styles from "./index.module.scss";

import { Currency, SalesChannel } from "@/payload-types";
import { DashboardEmptyState } from "./DashboardEmpty";
import { TopProducts } from "./TopProducts";
import { GoogleReports } from "./GoogleReports";

export const formatPrice = (price: number, currency: Currency | null): string => {
  const value = price || 0;
  return (currency?.symbol || "$") + " " + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
export const formatNumber = (value: number) => (value || 0).toLocaleString("en-US", { maximumFractionDigits: 1 });

const BLUE = "#0891B2";

/** "↗ 12%" in green, or "↘ 12%" in red; lowerIsBetter flips the colours (for a search position). */
export const Change: React.FC<{ now: number; before: number; lowerIsBetter?: boolean }> = ({ now, before, lowerIsBetter }) => {
  if (!before && !now) return <span className={styles.changeFlat}>0%</span>;
  if (!before) return null;
  const ratio = (now - before) / Math.abs(before);
  const up = ratio >= 0;
  const good = lowerIsBetter ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={good ? styles.changeGood : styles.changeBad}>
      <Icon size={12} strokeWidth={2.5} />
      {Math.abs(Math.round(ratio * 100))}%
    </span>
  );
};

/** A card with a title, its main value, the change and a small trend line. */
export const Kpi: React.FC<{ title: string; value: string; now: number; before: number; series?: { v: number }[]; lowerIsBetter?: boolean; loading?: boolean }> = ({ title, value, now, before, series, lowerIsBetter, loading }) => (
  <div className={styles.kpi}>
    <span className={styles.kpiTitle}>{title}</span>
    <div className={styles.kpiRow}>
      <div className={styles.kpiValue}>
        {loading ? <span className={styles.placeholder} /> : value}
        {!loading && <Change now={now} before={before} lowerIsBetter={lowerIsBetter} />}
      </div>
      {series && series.length > 1 && (
        <div className={styles.spark}>
          <ResponsiveContainer width="100%" height={32}>
            <LineChart data={series}>
              <Line type="monotone" dataKey="v" stroke={BLUE} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  </div>
);

/** Over-time chart: this period as a filled line, the period before as a dotted one. */
export const TrendChart: React.FC<{ data: any[]; dataKey: string; label: string; previousLabel: string; format: (value: number) => string; height?: number }> = ({ data, dataKey, label, previousLabel, format, height = 220 }) => (
  <>
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`fill-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={BLUE} stopOpacity={0.15} />
            <stop offset="100%" stopColor={BLUE} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--theme-elevation-100)" />
        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: "var(--theme-elevation-500)", fontSize: 11 }} minTickGap={32} dy={6} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--theme-elevation-500)", fontSize: 11 }} width={48} tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v * 10) / 10))} />
        <Tooltip
          contentStyle={{ background: "var(--theme-elevation-0)", border: "1px solid var(--theme-elevation-150)", borderRadius: 8, fontSize: 12 }}
          formatter={(value: any, name: any) => [format(Number(value) || 0), name === `prev_${dataKey}` ? previousLabel : label]}
        />
        <Area type="monotone" dataKey={`prev_${dataKey}`} stroke="var(--theme-elevation-400)" strokeDasharray="3 3" strokeWidth={1.5} fill="none" dot={false} isAnimationActive={false} />
        <Area type="monotone" dataKey={dataKey} stroke={BLUE} strokeWidth={2} fill={`url(#fill-${dataKey})`} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
      </AreaChart>
    </ResponsiveContainer>
    <div className={styles.legend}>
      <span>
        <i className={styles.legendLine} /> {label}
      </span>
      <span>
        <i className={styles.legendDotted} /> {previousLabel}
      </span>
    </div>
  </>
);

const RANGES = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 90, label: "Last 90 days" },
];
const isoDay = (date: Date) => date.toISOString().split("T")[0]!;
const shortDate = (value?: string) => (value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

const DashboardStats: React.FC<{ salesChannels: SalesChannel[] }> = ({ salesChannels }) => {
  const [data, setData] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>({});
  const [previous, setPrevious] = useState<any>({});
  const [range, setRange] = useState<any>(null);
  const [currency, setCurrency] = useState<Currency | null>(null);
  const [topProducts, setTopProducts] = useState<any[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showEmptyState, setShowEmptyState] = useState(false);
  const [open, setOpen] = useState<"date" | "channel" | null>(null);
  const [days, setDays] = useState<number | null>(30);
  const [dateRange, setDateRange] = useState({ from: isoDay(new Date(Date.now() - 29 * 86400000)), to: isoDay(new Date()) });
  const menus = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (menus.current && !menus.current.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    let stale = false;
    (async () => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({ from: dateRange.from, to: dateRange.to });
        if (activeChannelId) params.append("channel", activeChannelId);
        const res = await fetch(`/api/stats/dashboard?${params.toString()}`);
        if (stale) return;
        if (res.status === 404 || res.status === 400) {
          setShowEmptyState(true);
          return;
        }
        const json = await res.json();
        if (stale || !res.ok) return;
        setData(json.chartData || []);
        setMetrics(json.metrics || {});
        setPrevious(json.previous || {});
        setRange(json.range || null);
        setCurrency(json.currency);
        if (!activeChannelId && json.salesChannelId) setActiveChannelId(json.salesChannelId);
        setTopProducts(json.topProducts || []);
        setShowEmptyState(false);
      } catch (error) {
        console.error("Dashboard fetch error:", error);
      } finally {
        if (!stale) setIsLoading(false);
      }
    })();
    return () => {
      stale = true;
    };
  }, [dateRange, activeChannelId]);

  if (showEmptyState) {
    return (
      <div className={styles.dashboard}>
        <DashboardEmptyState />
      </div>
    );
  }

  const pickDays = (n: number) => {
    setDays(n);
    setDateRange({ from: isoDay(new Date(Date.now() - (n - 1) * 86400000)), to: isoDay(new Date()) });
    setOpen(null);
  };
  const rangeLabel = RANGES.find((r) => r.days === days)?.label || `${shortDate(dateRange.from)} – ${shortDate(dateRange.to)}`;
  const channelName = salesChannels.find((c) => c.id === activeChannelId)?.name || "All channels";
  const money = (value: number) => formatPrice(value, currency);
  const spark = (key: string, divide?: string) => data.map((day) => ({ v: divide ? (day[divide] ? day[key] / day[divide] : 0) : day[key] || 0 }));
  const breakdown = [
    { label: "Gross sales", now: metrics.subtotal || 0, before: previous.subtotal || 0 },
    { label: "Discounts", now: -(metrics.discounts || 0), before: -(previous.discounts || 0) },
    { label: "Shipping charges", now: metrics.shipping || 0, before: previous.shipping || 0 },
    { label: "Taxes", now: metrics.taxes || 0, before: previous.taxes || 0 },
    { label: "Total sales", now: metrics.grossSales || 0, before: previous.grossSales || 0, total: true },
  ];

  return (
    <div className={styles.dashboard}>
      <div className={styles.header}>
        <h2 className={styles.title}>Overview</h2>
      </div>

      <div className={styles.toolbar} ref={menus}>
        <div className={styles.menuWrap}>
          <button type="button" className={styles.chip} onClick={() => setOpen(open === "date" ? null : "date")}>
            <Calendar size={14} />
            {rangeLabel}
          </button>
          {open === "date" && (
            <div className={styles.menu}>
              {RANGES.map((r) => (
                <button type="button" key={r.days} className={`${styles.menuItem} ${days === r.days ? styles.menuItemActive : ""}`} onClick={() => pickDays(r.days)}>
                  {r.label}
                </button>
              ))}
              <div className={styles.menuDates}>
                <input type="date" value={dateRange.from} max={dateRange.to} onChange={(e) => (setDays(null), setDateRange((prev) => ({ ...prev, from: e.target.value })))} />
                <input type="date" value={dateRange.to} min={dateRange.from} onChange={(e) => (setDays(null), setDateRange((prev) => ({ ...prev, to: e.target.value })))} />
              </div>
            </div>
          )}
        </div>
        {range && <span className={styles.chipMuted}>Compared to {shortDate(range.prevFrom)} – {shortDate(range.prevTo)}</span>}
        {salesChannels.length > 1 && (
          <div className={styles.menuWrap}>
            <button type="button" className={styles.chip} onClick={() => setOpen(open === "channel" ? null : "channel")}>
              <Store size={14} />
              {channelName}
              <ChevronDown size={14} />
            </button>
            {open === "channel" && (
              <div className={styles.menu}>
                {salesChannels.map((channel) => (
                  <button
                    type="button"
                    key={channel.id}
                    className={`${styles.menuItem} ${activeChannelId === channel.id ? styles.menuItemActive : ""}`}
                    onClick={() => {
                      setActiveChannelId(channel.id);
                      setOpen(null);
                    }}
                  >
                    {channel.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={styles.kpis}>
        <Kpi title="Gross sales" value={money(metrics.grossSales)} now={metrics.grossSales || 0} before={previous.grossSales || 0} series={spark("sales")} loading={isLoading} />
        <Kpi title="Orders" value={formatNumber(metrics.paidOrders)} now={metrics.paidOrders || 0} before={previous.paidOrders || 0} series={spark("orders")} loading={isLoading} />
        <Kpi title="Average order value" value={money(metrics.averageOrderValue)} now={metrics.averageOrderValue || 0} before={previous.averageOrderValue || 0} series={spark("sales", "orders")} loading={isLoading} />
        <Kpi title="New customers" value={formatNumber(metrics.customersCount)} now={metrics.customersCount || 0} before={previous.customersCount || 0} loading={isLoading} />
      </div>

      <div className={styles.mainGrid}>
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>Total sales over time</h3>
          <div className={styles.bigValue}>
            {money(metrics.grossSales)} <Change now={metrics.grossSales || 0} before={previous.grossSales || 0} />
          </div>
          {metrics.unpaidCount > 0 && (
            <p className={styles.note}>
              {formatNumber(metrics.unpaidCount)} unpaid {metrics.unpaidCount === 1 ? "order" : "orders"} ({money(metrics.unpaidTotal)}) not counted
            </p>
          )}
          <TrendChart data={data} dataKey="sales" label={rangeLabel} previousLabel="Period before" format={money} />
        </section>

        <section className={styles.card}>
          <h3 className={styles.cardTitle}>Total sales breakdown</h3>
          <div className={styles.breakdown}>
            {breakdown.map((row) => (
              <div key={row.label} className={`${styles.breakdownRow} ${row.total ? styles.breakdownTotal : ""}`}>
                <span>{row.label}</span>
                <span className={styles.breakdownValue}>
                  {money(row.now)}
                  <span className={styles.breakdownChange}>{row.now || row.before ? <Change now={Math.abs(row.now)} before={Math.abs(row.before)} lowerIsBetter={row.label === "Discounts"} /> : <span className={styles.changeFlat}>—</span>}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className={styles.secondaryGrid}>
        <TopProducts products={topProducts} currency={currency} />
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>Orders over time</h3>
          <div className={styles.bigValue}>
            {formatNumber(metrics.paidOrders)} <Change now={metrics.paidOrders || 0} before={previous.paidOrders || 0} />
          </div>
          <TrendChart data={data} dataKey="orders" label={rangeLabel} previousLabel="Period before" format={formatNumber} height={160} />
        </section>
      </div>

      <GoogleReports days={days === 7 ? 7 : days === 90 ? 90 : 30} />
    </div>
  );
};

export default DashboardStats;
