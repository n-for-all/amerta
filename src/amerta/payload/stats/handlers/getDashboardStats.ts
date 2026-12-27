import { NextResponse } from "next/server";
import { checkRole } from "@/amerta/access/checkRole";
import { PayloadRequest } from "payload";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel"; // Ensure path is correct
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency"; // Ensure path is correct
import { User } from "@/payload-types";

export const getDashboardStats = async (request: PayloadRequest) => {
  // 1. Security Check
  if (!request.user || !checkRole(["admin"], request.user as User)) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url!);

  // 2. Sales Channel & Currency Logic
  // Try to get ID from URL, otherwise fetch the default channel from DB
  const paramChannelId = searchParams.get("channel");
  let activeChannel;

  if (paramChannelId) {
    activeChannel = await request.payload.findByID({
      collection: "sales-channel",
      id: paramChannelId,
    });
  } else {
    activeChannel = await getSalesChannel();
  }

  if (!activeChannel) {
    return NextResponse.json({ message: "No Sales Channel found" }, { status: 400 });
  }

  const currency = await getDefaultCurrency(activeChannel);

  // 3. Date Range Logic
  const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : new Date();
  const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : new Date();

  if (!searchParams.get("from")) from.setDate(to.getDate() - 30);
  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);

  // 4. Orders of the period, and of the period of the same length just before it (for the comparisons)
  const DAY = 86400000;
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY));
  const prevTo = new Date(from.getTime() - 1);
  const prevFrom = new Date(from.getTime() - days * DAY);
  const ordersBetween = (start: Date, end: Date) =>
    request.payload.find({
      collection: "orders",
      limit: 10000,
      depth: 1,
      where: {
        and: [{ createdAt: { greater_than_equal: start.toISOString() } }, { createdAt: { less_than_equal: end.toISOString() } }, { salesChannel: { in: [activeChannel.id] } }],
      },
    });
  const customersBetween = (start: Date, end: Date) =>
    request.payload.count({ collection: "customers", where: { and: [{ createdAt: { greater_than_equal: start.toISOString() } }, { createdAt: { less_than_equal: end.toISOString() } }] } });
  const [orders, previousOrders, customers, previousCustomers] = await Promise.all([ordersBetween(from, to), ordersBetween(prevFrom, prevTo), customersBetween(from, to), customersBetween(prevFrom, prevTo)]);

  // 5. Totals
  // Paid = the gateway confirmed the money (paidAt), or staff moved it past pending (COD, manual payments).
  // Unpaid = still pending: abandoned or declined checkouts. Cancelled / refunded count as neither.
  const PAID_STATUSES = ["processing", "shipped", "completed"];
  const isPaid = (order: any) => !!order.paidAt || PAID_STATUSES.includes(order.status);
  const isUnpaid = (order: any) => !isPaid(order) && (order.status === "pending" || order.status === "on-hold");
  const dayKey = (date: Date | string) => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const summarise = (docs: any[]) => {
    const totals = { grossSales: 0, netRevenue: 0, unpaidTotal: 0, unpaidCount: 0, paidOrders: 0, discounts: 0, shipping: 0, taxes: 0, subtotal: 0 };
    for (const order of docs) {
      const total = order.total || 0;
      if (isPaid(order)) {
        totals.grossSales += total;
        totals.netRevenue += (order.subtotal || total) - (order.tax || 0);
        totals.paidOrders += 1;
        totals.subtotal += order.subtotal || 0;
        totals.discounts += order.discountTotal || 0;
        totals.shipping += order.shippingTotal || 0;
        totals.taxes += order.tax || 0;
      } else if (isUnpaid(order)) {
        totals.unpaidTotal += total;
        totals.unpaidCount += 1;
      }
    }
    return { ...totals, averageOrderValue: totals.paidOrders ? totals.grossSales / totals.paidOrders : 0 };
  };
  const current = summarise(orders.docs);
  const previous = summarise(previousOrders.docs);

  // 6. One row a day, with the same day of the period before beside it
  const dateMap = new Map<string, { date: string; day: string; sales: number; unpaid: number; orders: number; prev_sales: number; prev_orders: number }>();
  const previousByDay = new Map<string, { sales: number; orders: number }>();
  for (const order of previousOrders.docs as any[]) {
    if (!isPaid(order)) continue;
    const key = dayKey(order.createdAt);
    const day = previousByDay.get(key) || { sales: 0, orders: 0 };
    day.sales += order.total || 0;
    day.orders += 1;
    previousByDay.set(key, day);
  }
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    const key = dayKey(d);
    const before = previousByDay.get(dayKey(new Date(d.getTime() - days * DAY)));
    dateMap.set(key, { date: key, day: d.toISOString().slice(0, 10), sales: 0, unpaid: 0, orders: 0, prev_sales: before?.sales || 0, prev_orders: before?.orders || 0 });
  }
  for (const order of orders.docs as any[]) {
    const day = dateMap.get(dayKey(order.createdAt));
    if (!day) continue;
    if (isPaid(order)) {
      day.sales += order.total || 0;
      day.orders += 1;
    } else if (isUnpaid(order)) day.unpaid += order.total || 0;
  }
  const { grossSales, netRevenue, unpaidTotal, unpaidCount } = current;

  const productMap = new Map<string, { name: string; revenue: number; quantity: number }>();

  orders.docs.filter(isPaid).forEach((order) => {
    // Check if order has items
    if (order.items && Array.isArray(order.items)) {
      order.items.forEach((item) => {
        // Handle different Payload schema structures (sometimes item is a direct relation, sometimes nested)
        const product = item.product;
        let productName = typeof product === "object" && product?.title ? product.title : "Unknown Product";

        if (item.variantText) {
          // Append variant info to product name if available
          productName += ` (${item.variantText})`;
        }
        // Ensure numbers
        const qty = item.quantity || 0;
        // Calculate item revenue (price * qty) or use item total if stored
        // Adjust this logic based on your exact schema
        const price = item.price || 0;
        const revenue = price * qty;

        if (productMap.has(productName)) {
          const entry = productMap.get(productName)!;
          entry.revenue += revenue;
          entry.quantity += qty;
        } else {
          productMap.set(productName, { name: productName, revenue, quantity: qty });
        }
      });
    }
  });

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  return NextResponse.json({
    chartData: Array.from(dateMap.values()),
    topProducts,
    metrics: {
      ordersCount: orders.totalDocs,
      grossSales,
      netRevenue,
      unpaidTotal,
      unpaidCount,
      customersCount: customers.totalDocs,
      sessions: 0,
      paidOrders: current.paidOrders,
      averageOrderValue: current.averageOrderValue,
      subtotal: current.subtotal,
      discounts: current.discounts,
      shipping: current.shipping,
      taxes: current.taxes,
    },
    previous: { ...previous, ordersCount: previousOrders.totalDocs, customersCount: previousCustomers.totalDocs },
    range: { from: from.toISOString(), to: to.toISOString(), prevFrom: prevFrom.toISOString(), prevTo: prevTo.toISOString() },
    currency: currency,
    salesChannelId: activeChannel?.id,
  });
};
