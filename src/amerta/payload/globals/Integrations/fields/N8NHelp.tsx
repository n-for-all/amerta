"use client";
import React from "react";
import { useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";

export const N8NHelp: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div
      style={{
        marginTop: "40px",
        padding: "25px 0 ",
        borderTop: "1px solid var(--theme-elevation-200)",
        borderRadius: "4px"
      }}
    >
      <h4 style={{ marginBottom: "15px", color: "var(--theme-text)" }}>{t(adminKey("n8nHelp_title"))}</h4>

      <ol style={{ paddingLeft: "20px", lineHeight: "1.8", color: "var(--theme-elevation-800)" }}>
        <li>
          <strong>{t(adminKey("n8nHelp_trigger"))}</strong> {t(adminKey("n8nHelp_triggerText"))}
          <code style={{ display: "block", background: "var(--theme-elevation-200)", padding: "2px 5px", borderRadius: "3px", marginLeft: "5px" }}>{`if(order.status === "processing") { //continue to Shippo/Easy Post }`}</code>
        </li>
        <li>
          <strong>{t(adminKey("n8nHelp_process"))}</strong> {t(adminKey("n8nHelp_processText"))}
          <code style={{ display: "block", background: "var(--theme-elevation-200)", padding: "2px 5px", borderRadius: "3px", marginLeft: "5px" }}>
            {`//loop through order.items and create shipment from order.items[index].product, you will get {length?: number | null; height?: number | null; weight?: number | null;}, then get tracking number from response`}
          </code>
        </li>
        <li>
          <strong>{t(adminKey("n8nHelp_finalize"))}</strong> {t(adminKey("n8nHelp_finalizeText"))}
          <code style={{ display: "block", background: "var(--theme-elevation-200)", padding: "2px 5px", borderRadius: "3px", marginLeft: "5px" }}>
            {`Save the tracking number to the order by calling Payload API: /api/orders/`}
            <strong>{`order?.id || ":id"`}</strong>
            <code style={{ background: "var(--theme-elevation-200)", padding: "2px 5px", borderRadius: "3px", marginLeft: "5px" }}>PUT</code>
          </code>
          <code style={{ display: "block", background: "var(--theme-elevation-200)", padding: "2px 5px", borderRadius: "3px", marginTop: "5px", marginLeft: "5px" }}>{`Update shippingTrackingNumber, shippingCarrier and status to shipped in the order fields`}</code>
          {t(adminKey("n8nHelp_emailBefore"))} <code style={{ background: "var(--theme-elevation-200)", padding: "2px 5px", borderRadius: "3px", marginLeft: "5px" }}>/:id/send-email</code> {t(adminKey("n8nHelp_emailAction"))} <strong>send_status_email</strong> {t(adminKey("n8nHelp_emailAfter"))}
        </li>
      </ol>

      <p style={{ marginTop: "15px", fontSize: "13px", fontStyle: "italic", opacity: 0.7 }}>{t(adminKey("n8nHelp_tip"))}</p>
    </div>
  );
};
