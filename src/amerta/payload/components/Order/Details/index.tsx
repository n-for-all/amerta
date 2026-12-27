"use client";
import React, { useEffect, useState } from "react";
import type { Order, Customer } from "@/payload-types";
import { useDocumentInfo, useFormFields, useTranslation } from "@payloadcms/ui";
import { adminKey, en as adminEn, type AdminKey } from "@/amerta/i18n/admin";
import styles from "./index.module.scss";
import { getAdminRelativeURL } from "@/amerta/utilities/getAdminURL";

const ORDER_SOURCE_LABELS: Record<string, AdminKey> = {
  catalog: "orderView_sourceCatalog",
  catalog_feed: "orderView_sourceCatalogFeed",
  catalog_whatsapp: "orderView_sourceCatalogWhatsapp",
};

const STATUS_KEYS: Record<string, AdminKey> = { pending: "orderStatus_pending", processing: "orderStatus_processing", shipped: "orderStatus_shipped", completed: "orderStatus_completed", cancelled: "orderStatus_cancelled", refunded: "orderStatus_refunded", "on-hold": "orderStatus_onHold" };

export const OrderDetails: React.FC = () => {
  const { data: savedData } = useDocumentInfo();
  const { t } = useTranslation();
  const tr = (key: AdminKey, values?: Record<string, unknown>) => t(adminKey(key), values as any) as string;

  const fields = useFormFields(([fields]) => fields);

  const order = savedData as Order | null;

  const getValue = (path: string, fallback: any) => {
    const liveField = fields[path];
    return liveField?.value !== undefined ? liveField.value : fallback;
  };

  const [liveCustomer, setLiveCustomer] = useState<Customer | null>(null);

  const orderedByValue = fields.orderedBy?.value;

  const isObject = typeof orderedByValue === "object" && orderedByValue !== null;
  const currentId = isObject ? (orderedByValue as any).id : orderedByValue;
  useEffect(() => {
    if (!currentId) {
      setLiveCustomer(null);
      return;
    }

    const savedCustomer = order?.orderedBy as Customer | undefined;
    if (savedCustomer && savedCustomer.id === currentId) {
      setLiveCustomer(savedCustomer);
      return;
    }

    const fetchCustomer = async () => {
      try {
        const resp = await fetch(`/api/customers/${currentId}`);
        if (resp.ok) {
          const data = await resp.json();
          setLiveCustomer(data);
        }
      } catch (err) {
        console.error("Failed to fetch live customer", err);
      }
    };

    fetchCustomer();
  }, [currentId, order?.orderedBy]);

  // Latest payment record for this order (created when the gateway confirms or declines the charge)
  const [payment, setPayment] = useState<{ status: string; transactionId?: string | null; createdAt?: string; updatedAt?: string } | null | undefined>(undefined);
  useEffect(() => {
    if (!order?.id) return;
    fetch(`/api/payments?where[order][equals]=${order.id}&sort=-updatedAt&limit=1&depth=0`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setPayment(data?.docs?.[0] || null))
      .catch(() => setPayment(null));
  }, [order?.id]);

  // "Check payment" button: asks the gateway (Mamo / Stripe) what happened to this order's payment
  type Lookup = {
    state: "paid" | "failed" | "processing" | "abandoned" | "not_started";
    summary: string;
    summaryKey?: string;
    summaryValues?: Record<string, string | number | undefined>;
    testMode: boolean;
    attempts: { id: string; status: string; amount: number; currencyCode: string; date: string | null; error?: string | null; card?: string | null }[];
    paymentUrl?: string | null;
    transactionId?: string | null;
    recorded?: boolean;
  };
  const [checking, setChecking] = useState(false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const checkPayment = async () => {
    if (!order?.id) return;
    setChecking(true);
    setLookupError(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/check-payment`, { method: "POST", credentials: "include" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || tr("orderView_checkFailed"));
      setLookup(data);
      if (data.recorded) {
        const p = await fetch(`/api/payments?where[order][equals]=${order.id}&sort=-updatedAt&limit=1&depth=0`, { credentials: "include" }).then((r) => r.json()).catch(() => null);
        setPayment(p?.docs?.[0] || null);
      }
    } catch (e: any) {
      setLookupError(e.message);
    } finally {
      setChecking(false);
    }
  };

  if (!order) return null;

  const paidAt = (order as any).paidAt as string | null | undefined;
  const paymentStatus = (() => {
    if (payment === undefined) return { label: "…", className: "" };
    if (payment?.status === "refunded") return { label: tr("orderStatus_refunded"), className: styles.badgeRefunded };
    if (payment?.status === "success" || paidAt) return { label: tr("orderView_paid"), className: styles.badgePaid };
    if (payment?.status === "failed") return { label: tr("orderView_paymentFailed"), className: styles.badgeUnpaid };
    return { label: tr("orderView_notPaid"), className: styles.badgeUnpaid };
  })();
  const paymentDate = paidAt || (payment?.status === "success" ? payment.updatedAt : null);

  const liveStatus = getValue("status", order.status);

  const liveCreatedAt = getValue("createdAt", order.createdAt);

  const liveOrderedByRaw = getValue("orderedBy", order.orderedBy);
  const getCustomerData = () => {
    const customer = liveCustomer || (typeof order.orderedBy === "object" ? order.orderedBy : null);

    if (!customer) return { name: "", email: "", badge: "guest", id: null };

    const firstName = customer.firstName || "";
    const lastName = customer.lastName || "";
    const name = `${firstName} ${lastName}`.trim();
    const badge = customer.hasAccount === "1" ? "account" : "guest";
    // Guests get a placeholder login email (guest_123@email.com); the address they typed is contact_email
    const realEmail = badge === "guest" ? customer.contact_email || customer.email : customer.email;
    const email = realEmail ? `<${realEmail}>` : "";
    const id = customer.id || null;

    return { name, email, badge, id };
  };

  const { name: customerFullName, email: customerEmail, badge: customerBadge, id: customerId } = getCustomerData();
  const customerName = `${customerFullName} ${customerEmail}`.trim();

  const savedAddr = order.address || {};
  const addr = {
    firstName: getValue("address.firstName", savedAddr.firstName),
    lastName: getValue("address.lastName", savedAddr.lastName),
    country: getValue("address.country", savedAddr.country),
    address: getValue("address.address", savedAddr.address),
    city: getValue("address.city", savedAddr.city),
    phoneCountryCode: getValue("address.phoneCountryCode", savedAddr.phoneCountryCode),
    phone: getValue("address.phone", savedAddr.phone),
    apartment: getValue("address.apartment", savedAddr.apartment),
    building: getValue("address.building", savedAddr.building),
    floor: getValue("address.floor", savedAddr.floor),
    street: getValue("address.street", savedAddr.street),
    state: getValue("address.state", savedAddr.state),
    postalCode: getValue("address.postalCode", savedAddr.postalCode),
    countryName: getValue("address.countryName", savedAddr.countryName),
  };

  const savedBillingAddr = order.billingAddress || {};
  const billingAddr = {
    firstName: getValue("billingAddress.firstName", savedBillingAddr.firstName),
    lastName: getValue("billingAddress.lastName", savedBillingAddr.lastName),
    country: getValue("billingAddress.country", savedBillingAddr.country),
    address: getValue("billingAddress.address", savedBillingAddr.address),
    city: getValue("billingAddress.city", savedBillingAddr.city),
    phoneCountryCode: getValue("billingAddress.phoneCountryCode", savedBillingAddr.phoneCountryCode),
    phone: getValue("billingAddress.phone", savedBillingAddr.phone),
    apartment: getValue("billingAddress.apartment", savedBillingAddr.apartment),
    building: getValue("billingAddress.building", savedBillingAddr.building),
    floor: getValue("billingAddress.floor", savedBillingAddr.floor),
    street: getValue("billingAddress.street", savedBillingAddr.street),
    state: getValue("billingAddress.state", savedBillingAddr.state),
    postalCode: getValue("billingAddress.postalCode", savedBillingAddr.postalCode),
    countryName: getValue("billingAddress.countryName", savedBillingAddr.countryName),
  };

  const countryVal = addr.countryName;
  const countryLabel = countryVal && typeof countryVal === "object" && "name" in countryVal ? countryVal.name : ((countryVal as string) ?? "");

  const billingCountryVal = billingAddr.countryName;
  const billingCountryLabel = billingCountryVal && typeof billingCountryVal === "object" && "name" in billingCountryVal ? billingCountryVal.name : ((billingCountryVal as string) ?? "");

  return (
    <div className={styles.wrapper}>
      <h2 className={styles.heading}>{tr("orderView_heading", { orderId: order.orderId })}</h2>

      <p className={styles.subHeading}>
        {tr("orderView_paymentVia", { method: order.paymentMethodName || "---" })} • {tr("orderView_shippingVia", { method: order.shippingMethodName || "---" })}
        {order.isFreeShipping && <span className={styles.freeShippingTag}>{tr("orderView_freeShipping")}</span>}
      </p>

      <div className={styles.columns}>
        {}
        <div className={styles.column}>
          <h3 className={styles.columnTitle}>{tr("orderView_general")}</h3>

          <div className={styles.row}>
            <div className={styles.label}>{tr("orderView_dateCreated")}:</div>
            <div className={styles.value}>{liveCreatedAt ? new Date(liveCreatedAt).toLocaleDateString() : "—"}</div>
          </div>

          <div className={styles.row}>
            <div className={styles.label}>{tr("cron_status")}:</div>
            <div className={styles.value}>{liveStatus ? (STATUS_KEYS[liveStatus] ? tr(STATUS_KEYS[liveStatus]) : liveStatus) : "—"}</div>
          </div>

          {order.source && (
            <div className={styles.row}>
              <div className={styles.label}>{tr("label_source")}:</div>
              <div className={styles.value}>
                <span className={`${styles.badge} ${styles.badgeSource}`}>{ORDER_SOURCE_LABELS[order.source] ? tr(ORDER_SOURCE_LABELS[order.source]!) : order.source}</span>
              </div>
            </div>
          )}

          <div className={styles.row}>
            <div className={styles.label}>{tr("orderView_payment")}:</div>
            <div className={styles.value}>
              <span className={`${styles.badge} ${paymentStatus.className}`}>{paymentStatus.label}</span>
              {paymentDate && ` ${new Date(paymentDate).toLocaleString()}`}
              {payment?.transactionId && <div className={styles.valueMuted}>{tr("activity_transaction", { id: payment.transactionId })}</div>}
              <div>
                <button type="button" className={styles.checkButton} onClick={checkPayment} disabled={checking}>
                  {checking ? tr("orderView_checking") : order.paymentMethodName ? tr("orderView_checkPaymentOn", { method: order.paymentMethodName }) : tr("orderView_checkPayment")}
                </button>
              </div>
            </div>
          </div>

          {(lookup || lookupError) && (
            <div className={styles.lookup}>
              {lookupError ? (
                <p className={styles.lookupError}>{lookupError}</p>
              ) : lookup ? (
                <>
                  <p className={styles.lookupTitle}>
                    {{ paid: `✅ ${tr("orderView_paid")}`, failed: `❌ ${tr("orderView_declined")}`, processing: `⏳ ${tr("orderStatus_processing")}`, abandoned: `🛒 ${tr("orderView_abandoned")}`, not_started: `🛒 ${tr("orderView_neverReachedPayment")}` }[lookup.state]}
                    {lookup.testMode && <span className={styles.lookupTest}> {tr("orderView_testMode")}</span>}
                  </p>
                  <p className={styles.lookupSummary}>{lookup.summaryKey && lookup.summaryKey in adminEn ? tr(lookup.summaryKey as AdminKey, lookup.summaryValues) : lookup.summary}</p>
                  {lookup.recorded && <p className={styles.lookupSummary}><strong>{tr("orderView_paymentRecorded")}</strong></p>}
                  {lookup.attempts.length > 0 && (
                    <ul className={styles.attempts}>
                      {lookup.attempts.map((a) => (
                        <li key={a.id}>
                          <strong>{`paymentAttempt_${a.status}` in adminEn ? tr(`paymentAttempt_${a.status}` as AdminKey) : a.status}</strong> · {a.amount.toFixed(2)} {a.currencyCode}
                          {a.card && ` · ${a.card}`}
                          {a.date && ` · ${new Date(a.date).toLocaleString()}`}
                          {a.error && <div className={styles.lookupError}>{a.error}</div>}
                          <div className={styles.valueMuted}>{a.id}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {lookup.paymentUrl && lookup.state !== "paid" && (
                    <p className={styles.lookupSummary}>
                      {tr("orderView_paymentLink")}:{" "}
                      <a href={lookup.paymentUrl} target="_blank" rel="noreferrer">{lookup.paymentUrl}</a>{" "}
                      <button
                        type="button"
                        className={styles.checkButton}
                        onClick={() => {
                          navigator.clipboard?.writeText(lookup.paymentUrl!).then(() => {
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1500);
                          });
                        }}
                      >
                        {copied ? tr("common_copied") : tr("common_copy")}
                      </button>
                    </p>
                  )}
                </>
              ) : null}
            </div>
          )}

          <div className={styles.row}>
            <div className={styles.label}>{tr("label_customer")}:</div>
            <div className={styles.value}>
              {customerId ? (
                <a href={getAdminRelativeURL(`/collections/customer/${customerId}`)} className={styles.customerLink}>
                  <span className={`${styles.badge} ${customerBadge === "account" ? styles.badgeAccount : styles.badgeGuest}`}>{customerBadge === "account" ? tr("orderView_account") : tr("common_guest")}</span>
                  {customerName && ` ${customerName}`}
                </a>
              ) : (
                <>
                  <span className={`${styles.badge} ${customerBadge === "account" ? styles.badgeAccount : styles.badgeGuest}`}>{customerBadge === "account" ? tr("orderView_account") : tr("common_guest")}</span>
                  {customerName && ` ${customerName}`}
                </>
              )}
            </div>
          </div>
        </div>

        {}
        <div className={styles.column}>
          <h3 className={styles.columnTitle}>{tr("orderView_billing")}</h3>

          {}
          {billingAddr && (billingAddr.firstName || billingAddr.lastName || billingAddr.address || billingAddr.city) ? (
            <>
              <p className={styles.value}>
                {billingAddr.firstName} {billingAddr.lastName}
              </p>
              {billingAddr.address && <p className={styles.value}>{billingAddr.address}</p>}
              {(billingAddr.city || billingCountryLabel) && <p className={styles.value}>{[billingAddr.city, billingCountryLabel].filter(Boolean).join(", ")}</p>}

              {billingAddr.phone && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_phone")}:</p>
                  <p className={styles.value}>
                    {billingAddr.phoneCountryCode} {billingAddr.phone}
                  </p>
                </>
              )}

              {billingAddr.apartment && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_apartment")}:</p>
                  <p className={styles.value}>{billingAddr.apartment}</p>
                </>
              )}

              {billingAddr.building && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_building")}:</p>
                  <p className={styles.value}>{billingAddr.building}</p>
                </>
              )}

              {billingAddr.floor && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_floor")}:</p>
                  <p className={styles.value}>{billingAddr.floor}</p>
                </>
              )}

              {billingAddr.street && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_street")}:</p>
                  <p className={styles.value}>{billingAddr.street}</p>
                </>
              )}

              {billingAddr.state && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_state")}:</p>
                  <p className={styles.value}>{billingAddr.state}</p>
                </>
              )}

              {billingAddr.postalCode && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_postalCode")}:</p>
                  <p className={styles.value}>{billingAddr.postalCode}</p>
                </>
              )}
            </>
          ) : (
            <p className={styles.valueMuted}>{tr("orderView_noBillingAddress")}</p>
          )}
        </div>

        {}
        <div className={styles.column}>
          <h3 className={styles.columnTitle}>{tr("orderView_shipping")}</h3>

          {}
          {addr ? (
            <>
              <p className={styles.value}>
                {addr.firstName} {addr.lastName}
              </p>
              {addr.address && <p className={styles.value}>{addr.address}</p>}
              {(addr.city || countryLabel) && <p className={styles.value}>{[addr.city, countryLabel].filter(Boolean).join(", ")}</p>}

              {addr.phone && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_phone")}:</p>
                  <p className={styles.value}>
                    {addr.phoneCountryCode} {addr.phone}
                  </p>
                </>
              )}

              {addr.apartment && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_apartment")}:</p>
                  <p className={styles.value}>{addr.apartment}</p>
                </>
              )}

              {addr.building && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_building")}:</p>
                  <p className={styles.value}>{addr.building}</p>
                </>
              )}

              {addr.floor && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_floor")}:</p>
                  <p className={styles.value}>{addr.floor}</p>
                </>
              )}

              {addr.street && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_street")}:</p>
                  <p className={styles.value}>{addr.street}</p>
                </>
              )}

              {addr.state && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_state")}:</p>
                  <p className={styles.value}>{addr.state}</p>
                </>
              )}

              {addr.postalCode && (
                <>
                  <p className={styles.inlineLabel}>{tr("orderView_postalCode")}:</p>
                  <p className={styles.value}>{addr.postalCode}</p>
                </>
              )}
            </>
          ) : (
            <p className={styles.valueMuted}>{tr("orderView_noShippingAddress")}</p>
          )}
        </div>
      </div>

      {}
      {order.orderNote && (
        <div className={styles.orderNoteSection}>
          <h3 className={styles.columnTitle}>{tr("label_orderNote")}</h3>
          <div className={styles.orderNote}>
            <p className={styles.value}>{order.orderNote}</p>
          </div>
        </div>
      )}
    </div>
  );
};
