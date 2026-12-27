"use client";

import React, { useState, useEffect } from "react";
import { Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, ComposedChart } from "recharts";
import { ArrowDownRight, ArrowUpRight, Calendar, Loader2, ChevronDown, Store } from "lucide-react";
import styles from "./index.module.scss";
import { useTranslation } from "@payloadcms/ui";
import { rtlLanguages } from "@payloadcms/translations";
import { adminKey, type AdminKey } from "@/amerta/i18n/admin";

import { Currency, SalesChannel } from "@/payload-types";
import { DashboardEmptyState } from "./DashboardEmpty";
import { TopProducts } from "./TopProducts";
import { GrowthChart } from "./GrowthChart";
import { GoogleListCards, dayLabel, searchOf, useGoogleReport, visitsOf } from "./GoogleReports";

/** Money in the staff member's language: "AED 130.00" in English, "130.00 د.إ.‏" in Arabic (digits stay Latin). */
export const formatPrice = (price: number, currency: Currency | null): string => {
  const finalPrice = price || 0;
  const language = typeof document !== "undefined" ? document.documentElement.lang || "en" : "en";
  if (currency?.code) {
    try {
      return new Intl.NumberFormat(language, { style: "currency", currency: currency.code, numberingSystem: "latn" }).format(finalPrice);
    } catch {
      /* a code the browser does not know: the stored symbol below */
    }
  }
  return (currency?.symbol || "$") + " " + finalPrice.toFixed(2);
};
export const formatNumber = (value: number) => (value || 0).toLocaleString("en-US", { maximumFractionDigits: 1 });

/** The admin's text for a key, in the staff member's language: const tr = useAdminText(); tr("dash_today") */
export const useAdminText = () => {
  const { t, i18n } = useTranslation();
  const tr = (key: AdminKey, values?: Record<string, unknown>) => t(adminKey(key), values as any) as string;
  return { tr, language: i18n.language, rtl: (rtlLanguages as readonly string[]).includes(i18n.language) };
};
/** "Dec 1", or "1 ديسمبر" in Arabic (Western digits), from a YYYY-MM-DD day */
export const shortDay = (day: string, language: string) => {
  const [year, month, date] = String(day).split("-").map(Number);
  if (!year || !month || !date) return day;
  return new Date(year, month - 1, date).toLocaleDateString(language === "ar" ? "ar-u-nu-latn" : "en-US", { month: "short", day: "numeric" });
};

/** The change against the period before: an arrow and a percentage, green when better and red when worse. */
export const Change: React.FC<{ now: number; before: number; lowerIsBetter?: boolean }> = ({ now, before, lowerIsBetter }) => {
  const { tr } = useAdminText();
  const title = tr("dash_comparedBefore");
  if (!before) return null;
  const ratio = (now - before) / Math.abs(before);
  const up = ratio >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={(lowerIsBetter ? !up : up) ? styles.trendUp : styles.trendDown} title={title}>
      <Icon size={13} />
      {Math.abs(Math.round(ratio * 100))}%
    </span>
  );
};

const DashboardStats: React.FC<{ salesChannels: SalesChannel[] }> = ({ salesChannels }) => {
  const { tr, language, rtl } = useAdminText();
  const [data, setData] = useState<any[]>([]);
  const [metrics, setMetrics] = useState({
    ordersCount: 0,
    grossSales: 0,
    netRevenue: 0,
    unpaidTotal: 0,
    unpaidCount: 0,
    customersCount: 0,
    sessions: 0,
  });

  const [previous, setPrevious] = useState<any>({});
  const [currency, setCurrency] = useState<Currency | null>(null);
  const [topProducts, setTopProducts] = useState<any[]>([]);

  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [showEmptyState, setShowEmptyState] = useState(false);

  // Dropdown States
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showChannelPicker, setShowChannelPicker] = useState(false);

  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({
    from: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split("T")[0]!,
    to: new Date().toISOString().split("T")[0]!,
  });

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams({
        from: dateRange.from,
        to: dateRange.to,
      });

      // If we have a specific channel selected, send it.
      // Otherwise API might default to "All" or "Primary" depending on your logic.
      if (activeChannelId) {
        queryParams.append("channel", activeChannelId);
      }

      const res = await fetch(`/api/stats/dashboard?${queryParams.toString()}`);

      if (res.status === 404 || res.status === 400) {
        setShowEmptyState(true);
        return;
      }

      const json = await res.json();

      if (res.ok) {
        setData(json.chartData);
        setMetrics(json.metrics);
        setPrevious(json.previous || {});
        setCurrency(json.currency);

        // Only set active ID from API if we don't have one selected yet
        if (!activeChannelId && json.salesChannelId) {
          setActiveChannelId(json.salesChannelId);
        }

        setTopProducts(json.topProducts || []);
        setShowEmptyState(false);
      }
    } catch (error) {
      console.error("Dashboard fetch error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Re-fetch when Date OR Channel changes
  useEffect(() => {
    fetchData();
  }, [dateRange, activeChannelId]);

  // Google Analytics and Search Console, for the same dates (only when a key is saved in Settings → Google).
  // Their daily figures join the sales chart, and visits give the conversion rate: paid orders out of sessions.
  const google = useGoogleReport(dateRange.from, dateRange.to);
  const visits = visitsOf(google);
  const search = searchOf(google);
  const [hidden, setHidden] = useState<string[]>([]);
  const sessionsByDay = new Map((visits?.daily || []).map((row) => [dayLabel(row.date), row.sessions]));
  const clicksByDay = new Map((search?.daily || []).map((row) => [dayLabel(row.date), row.clicks]));
  const chartData = data.map((row) => ({ ...row, sessions: sessionsByDay.get(row.date) ?? null, clicks: clicksByDay.get(row.date) ?? null }));
  const paidOrders = (metrics as any).paidOrders || 0;
  const conversion = visits && visits.totals.sessions.value ? paidOrders / visits.totals.sessions.value : 0;
  const conversionBefore = visits && visits.totals.sessions.previous ? (previous.paidOrders || 0) / visits.totals.sessions.previous : 0;
  const legendItem = (key: string, label: string, dot: React.ReactNode) => (
    <button type="button" key={key} className={`${styles.legendItem} ${hidden.includes(key) ? styles.legendOff : ""}`} onClick={() => setHidden((now) => (now.includes(key) ? now.filter((item) => item !== key) : [...now, key]))} title={tr("dash_showHide")}>
      {dot}
      {label}
    </button>
  );

  // Helper to get channel label
  const activeChannelName = salesChannels.find((c) => c.id === activeChannelId)?.name || tr("dash_allChannels");

  if (showEmptyState) {
    return (
      <div className={styles.dashboardContainer}>
        <DashboardEmptyState />
      </div>
    );
  }

  return (
    <div className={styles.dashboardContainer}>
      <div className={styles.dashboardContainerInner}>
        <div className={styles.header}>
          <h2 className={styles.title}>{tr("dash_analytics")}</h2>
          <div className={styles.controls}>
            {/* --- Date Picker --- */}
            <div className={styles.dropdownWrapper}>
              <button
                className={styles.controlBtn}
                onClick={() => {
                  setShowDatePicker(!showDatePicker);
                  setShowChannelPicker(false);
                }}
              >
                <Calendar className={styles.iconSmall} />
                {showDatePicker ? tr("dash_close") : tr("dash_dateRange")}
              </button>

              {showDatePicker && (
                <div className={styles.dropdownPopup}>
                  <input type="date" value={dateRange.from} onChange={(e) => setDateRange((prev) => ({ ...prev, from: e.target.value }))} className={styles.dateInput} />
                  <span className={styles.separator}>-</span>
                  <input type="date" value={dateRange.to} onChange={(e) => setDateRange((prev) => ({ ...prev, to: e.target.value }))} className={styles.dateInput} />
                </div>
              )}
            </div>

            {/* --- Sales Channel Picker --- */}
            <div className={styles.dropdownWrapper}>
              <button
                className={styles.controlBtn}
                onClick={() => {
                  setShowChannelPicker(!showChannelPicker);
                  setShowDatePicker(false);
                }}
              >
                <Store className={styles.iconSmall} />
                <span>{activeChannelName}</span>
                <ChevronDown className={styles.iconTiny} />
              </button>

              {showChannelPicker && (
                <div className={styles.dropdownPopup}>
                  <div className={styles.channelList}>
                    {/* Optional: 'All Channels' option */}
                    <button
                      className={`${styles.channelOption} ${!activeChannelId ? styles.active : ""}`}
                      onClick={() => {
                        setActiveChannelId(null); // Or however your API handles "All"
                        setShowChannelPicker(false);
                      }}
                    >
                      {tr("dash_allChannels")}
                    </button>

                    {salesChannels.map((channel) => (
                      <button
                        key={channel.id}
                        className={`${styles.channelOption} ${activeChannelId === channel.id ? styles.active : ""}`}
                        onClick={() => {
                          setActiveChannelId(channel.id);
                          setShowChannelPicker(false);
                        }}
                      >
                        {channel.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={styles.statsGrid}>
          {/* Total Orders */}
          <div className={styles.statCard}>
            <div className={styles.cardHeader}>
              <span className={styles.cardTitle}>{tr("dash_totalOrders")}</span>
            </div>
            <div className={styles.cardValue}>
              {isLoading ? <Loader2 className={styles.spinner} /> : metrics.ordersCount}
              {!isLoading && <Change now={metrics.ordersCount} before={previous.ordersCount || 0} />}
              {!isLoading && metrics.unpaidCount > 0 && <span className={styles.trendUnpaid}>{tr("dash_unpaidCount", { count: metrics.unpaidCount })}</span>}
            </div>
          </div>

          {/* Total Sales */}
          <div className={styles.statCard}>
            <div className={styles.cardHeader}>
              <span className={styles.cardTitle}>{tr("dash_totalSales")}</span>
            </div>
            <div className={styles.cardValue}>
              {isLoading ? <Loader2 className={styles.spinner} /> : formatPrice(metrics.grossSales, currency)}
              {!isLoading && <Change now={metrics.grossSales} before={previous.grossSales || 0} />}
              {!isLoading && metrics.unpaidTotal > 0 && <span className={styles.trendUnpaid}>{tr("dash_unpaidAmount", { amount: formatPrice(metrics.unpaidTotal, currency) })}</span>}
            </div>
            <div className={styles.subMetricsContainer} style={{ display: "none" }}>
              <div className={styles.subMetric}>
                <span className={styles.subLabel}>{tr("dash_revenue")}</span>
                <span className={styles.subValue}>{formatPrice(metrics.netRevenue, currency)}</span>
              </div>
              <div className={styles.subMetric}>
                <span className={styles.subLabel}>{tr("dash_gross")}</span>
                <span className={styles.subValue}>{formatPrice(metrics.grossSales, currency)}</span>
              </div>
            </div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.cardHeader}>
              <span className={styles.cardTitle}>{tr("dash_averageOrderValue")}</span>
            </div>
            <div className={styles.cardValue}>
              {isLoading ? <Loader2 className={styles.spinner} /> : formatPrice((metrics as any).averageOrderValue, currency)}
              {!isLoading && <Change now={(metrics as any).averageOrderValue || 0} before={previous.averageOrderValue || 0} />}
            </div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.cardHeader}>
              <span className={styles.cardTitle}>{tr("dash_customers")}</span>
            </div>
            <div className={styles.cardValue}>
              {isLoading ? <Loader2 className={styles.spinner} /> : metrics.customersCount}
              {!isLoading && <Change now={metrics.customersCount} before={previous.customersCount || 0} />}
            </div>
          </div>
          {visits && (
            <div className={styles.statCard}>
              <div className={styles.cardHeader}>
                <span className={styles.cardTitle} title={tr("dash_visitsTitle")}>
                  {tr("dash_visits")}
                </span>
              </div>
              <div className={styles.cardValue}>
                {formatNumber(visits.totals.sessions.value)}
                <Change now={visits.totals.sessions.value} before={visits.totals.sessions.previous} />
              </div>
            </div>
          )}
          {visits && (
            <div className={styles.statCard}>
              <div className={styles.cardHeader}>
                <span className={styles.cardTitle} title={tr("dash_conversionTitle")}>
                  {tr("dash_conversionRate")}
                </span>
              </div>
              <div className={styles.cardValue}>
                {isLoading ? <Loader2 className={styles.spinner} /> : `${(conversion * 100).toFixed(2)}%`}
                {!isLoading && <Change now={conversion} before={conversionBefore} />}
              </div>
            </div>
          )}
        </div>
        <div className={styles.chartContainer}>
          {/* The chart is drawn left to right even in Arabic (it is mirrored above by hand); right-to-left text
              layout would push the axis numbers onto the plot */}
          <ResponsiveContainer width="100%" height={280} style={{ direction: "ltr" }}>
            {/* Right-to-left languages read the chart the other way: newest day on the left, money axis on the right */}
            <ComposedChart data={chartData} margin={{ top: 20, ...(rtl ? { left: visits || search ? 0 : 30, right: 0 } : { right: visits || search ? 0 : 30, left: 0 }), bottom: 0 }}>
              <defs>
                <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E1E3E5" />
              <XAxis dataKey="day" tickFormatter={(day) => shortDay(day, language)} axisLine={false} tickLine={false} tick={{ fill: "#6D7175", fontSize: 12 }} dy={10} minTickGap={30} reversed={rtl} />
              <YAxis yAxisId="sales" orientation={rtl ? "right" : "left"} axisLine={false} tickLine={false} tick={{ fill: "#6D7175", fontSize: 12 }} tickFormatter={(value) => `${(value / 1000).toFixed(2)}k`} />
              {/* Visits and search clicks are counts, not money: their own scale, on the other side */}
              {(visits || search) && <YAxis yAxisId="visits" orientation={rtl ? "left" : "right"} axisLine={false} tickLine={false} allowDecimals={false} tick={{ fill: "#6D7175", fontSize: 12 }} />}
              <Tooltip
                contentStyle={{
                  direction: rtl ? "rtl" : "ltr",
                  borderRadius: "8px",
                  border: "none",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
                }}
                labelFormatter={(day: any) => shortDay(String(day), language)}
                formatter={(value: any, name: any) => [name === tr("dash_visits") || name === tr("dash_searchClicks") ? formatNumber(Number(value) || 0) : formatPrice(Number(value) || 0, currency), name]}
              />
              <Line yAxisId="sales" hide={hidden.includes("prev_sales")} type="monotone" dataKey="prev_sales" stroke="#8C9196" strokeWidth={1.5} strokeDasharray="2 4" dot={false} activeDot={false} name={tr("dash_periodBefore")} />
              <Area yAxisId="sales" hide={hidden.includes("sales")} type="monotone" dataKey="sales" stroke="#3b82f6" fill="url(#colorSales)" strokeWidth={2} activeDot={{ r: 6, strokeWidth: 0 }} name={tr("dash_paidSales")} />
              <Line yAxisId="sales" hide={hidden.includes("unpaid")} type="monotone" dataKey="unpaid" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 5" dot={false} activeDot={{ r: 5, strokeWidth: 0 }} name={tr("dash_unpaidOrders")} />
              {visits && <Line yAxisId="visits" hide={hidden.includes("sessions")} type="monotone" dataKey="sessions" stroke="#8b5cf6" strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 0 }} name={tr("dash_visits")} />}
              {search && <Line yAxisId="visits" hide={hidden.includes("clicks")} type="monotone" dataKey="clicks" stroke="#10b981" strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 0 }} name={tr("dash_searchClicks")} />}
            </ComposedChart>
          </ResponsiveContainer>

          <div className={styles.chartLegend}>
            {legendItem("sales", tr("dash_paidSales"), <span className={styles.dot} style={{ background: "#3b82f6" }}></span>)}
            {legendItem("unpaid", tr("dash_unpaidOrdersLegend"), <span className={styles.dot} style={{ background: "#f59e0b" }}></span>)}
            {legendItem("prev_sales", tr("dash_salesPeriodBefore"), <span className={`${styles.dot} ${styles.dotPrevious}`}></span>)}
            {visits && legendItem("sessions", `${tr("dash_visits")} (${formatNumber(visits.totals.sessions.value)})`, <span className={styles.dot} style={{ background: "#8b5cf6" }}></span>)}
            {search && legendItem("clicks", `${tr("dash_searchClicks")} (${formatNumber(search.totals.clicks.value)})`, <span className={styles.dot} style={{ background: "#10b981" }}></span>)}
          </div>
        </div>
        <div className={styles.secondaryGrid}>
          <TopProducts products={topProducts} currency={currency} />
          <GrowthChart data={data} currency={currency} />
          <div className={styles.statCard}>
            <div className={styles.cardHeader}>
              <span className={styles.cardTitle}>{tr("dash_salesBreakdown")}</span>
            </div>
            <div className={styles.breakdown}>
              {[
                { label: tr("dash_grossSales"), now: (metrics as any).subtotal || 0, before: previous.subtotal || 0 },
                { label: tr("dash_discounts"), now: (metrics as any).discounts || 0, before: previous.discounts || 0, minus: true },
                { label: tr("dash_shipping"), now: (metrics as any).shipping || 0, before: previous.shipping || 0 },
                { label: tr("dash_taxes"), now: (metrics as any).taxes || 0, before: previous.taxes || 0 },
                { label: tr("dash_totalSalesRow"), now: metrics.grossSales || 0, before: previous.grossSales || 0, total: true },
              ].map((row) => (
                <div key={row.label} className={`${styles.breakdownRow} ${row.total ? styles.breakdownTotal : ""}`}>
                  <span>{row.label}</span>
                  <span className={styles.breakdownValue}>
                    <Change now={row.now} before={row.before} lowerIsBetter={row.minus} />
                    {row.minus && row.now ? "- " : ""}
                    {formatPrice(row.now, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <GoogleListCards report={google} />
        </div>
      </div>
    </div>
  );
};

export default DashboardStats;
