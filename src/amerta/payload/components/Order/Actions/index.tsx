"use client";

import React, { useState, useMemo } from "react";
import { useForm, Button, useDocumentInfo, useConfig, useModal, Modal, toast, useTranslation } from "@payloadcms/ui";
import { adminKey, type AdminKey } from "@/amerta/i18n/admin";

const modalSlug = "unsaved-order-warning";

export const OrderActions: React.FC = () => {
  const { id } = useDocumentInfo();
  const { config } = useConfig();
  const { fields } = useForm();
  const { toggleModal } = useModal();
  const { t } = useTranslation();
  const tr = (key: AdminKey, values?: Record<string, unknown>) => t(adminKey(key), values as any) as string;

  const [isOpen, setIsOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const isModified = useMemo(() => {
    if (!fields) return false;
    return Object.values(fields).some((field) => {
      if (!field || typeof field !== "object") return false;
      return field.value !== field.initialValue;
    });
  }, [fields]);

  const apiRoute = `${config.routes.api}/orders/${id}/send-email`;

  const handleAction = async (actionValue: string, label: string) => {
    if (isModified) {
      setIsOpen(false);
      toggleModal(modalSlug);
      return;
    }

    if (!id) {
      toast.error(tr("orderActions_saveFirst"));
      return;
    }

    setIsProcessing(true);
    setIsOpen(false);

    const toastId = toast.loading(tr("orderActions_sending", { label }));

    try {
      const res = await fetch(apiRoute, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: actionValue }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || tr("orderActions_sendFailed"));
      }

      toast.success(data.message ? `${label}: ${data.message}` : tr("orderActions_emailSent", { label }), { id: toastId });
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : tr("orderActions_sendFailed"), { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="order-actions-dropdown" style={{ position: "relative", display: "flex", alignItems: "center" }}>
      <button
        type="button"
        className={`btn btn--icon-style-without-border btn--size-medium btn--withoutPopup btn--style-primary ${isProcessing ? "btn--disabled" : ""}`}
        onClick={(e) => {
          e.preventDefault();
          setIsOpen(!isOpen);
        }}
        disabled={isProcessing}
        style={{ marginInlineEnd: "8px", display: "flex", alignItems: "center", gap: "8px" }}
      >
        <span className="btn__content">
          {isProcessing ? tr("orderActions_sendingShort") : tr("orderActions_menu")}{" "}
          <svg className="icon icon--chevron" height="100%" viewBox="0 0 20 20" width="100%" xmlns="http://www.w3.org/2000/svg">
            <path className="stroke" d="M14 8L10 12L6 8" strokeLinecap="square" />
          </svg>
        </span>
      </button>

      {isOpen && (
        <>
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 90 }} onClick={() => setIsOpen(false)} />

          <div
            style={{
              position: "absolute",
              top: "calc(100% + 5px)",
              insetInlineEnd: 0,
              backgroundColor: "var(--theme-elevation-100)",
              border: "1px solid var(--theme-elevation-200)",
              borderRadius: "4px",
              boxShadow: "0 5px 15px rgba(0,0,0,0.1)",
              width: "240px",
              zIndex: 100,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <MenuOption label={tr("orderActions_status")} desc={tr("orderActions_statusDescription")} onClick={() => handleAction("send_status_email", tr("orderActions_statusShort"))} />
            <MenuOption label={tr("orderActions_receipt")} desc={tr("orderActions_receiptDescription")} onClick={() => handleAction("resend_receipt", tr("orderActions_receiptShort"))} />
            <MenuOption label={tr("orderActions_invoice")} desc={tr("orderActions_invoiceDescription")} onClick={() => handleAction("resend_invoice", tr("orderActions_invoiceShort"))} />
            <MenuOption label={tr("orderActions_abandoned")} desc={tr("orderActions_abandonedDescription")} onClick={() => handleAction("send_abandoned_order", tr("orderActions_abandonedShort"))} />
          </div>
        </>
      )}

      <Modal slug={modalSlug} className="modal-dialog" style={{ display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div style={{ padding: "40px", maxWidth: "500px", backgroundColor: "var(--theme-elevation-100)", boxShadow: "0 5px 15px rgba(0,0,0,0.1)" }}>
          <h2 style={{ marginBottom: "20px" }}>{tr("orderActions_unsavedTitle")}</h2>
          <p style={{ marginBottom: "30px", lineHeight: "1.6" }}>
            {tr("orderActions_unsavedText")} <br />
            {tr("orderActions_unsavedSaveFirst")}
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <Button buttonStyle="secondary" onClick={() => toggleModal(modalSlug)}>
              {tr("orderActions_cancel")}
            </Button>
            <Button
              buttonStyle="primary"
              onClick={() => {
                toggleModal(modalSlug);
              }}
            >
              {tr("orderActions_willSave")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

const MenuOption = ({ label, desc, onClick }: any) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    style={{
      textAlign: "start",
      background: "none",
      border: "none",
      padding: "10px 12px",
      cursor: "pointer",
      width: "100%",
      borderBottom: "1px solid var(--theme-elevation-150)",
      display: "flex",
      flexDirection: "column",
    }}
    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--theme-elevation-150)")}
    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
  >
    <span style={{ fontWeight: 600, fontSize: "1rem" }}>{label}</span>
    <span style={{ fontSize: "0.9rem", opacity: 0.7, whiteSpace: "normal", display: "block", lineHeight: 1.2 }}>{desc}</span>
  </button>
);
