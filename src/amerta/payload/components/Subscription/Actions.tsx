"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Modal, toast, useConfig, useDocumentInfo, useForm, useFormFields, useModal } from "@payloadcms/ui";

const cancelModal = "cancel-subscription";
const unsavedModal = "unsaved-subscription-warning";

/** The buttons above a subscription in the admin: pause, resume, skip the next delivery, cancel */
export const SubscriptionActions: React.FC = () => {
  const { id } = useDocumentInfo();
  const { config } = useConfig();
  const { fields } = useForm();
  const { toggleModal } = useModal();
  const router = useRouter();
  const status = useFormFields(([formFields]) => formFields.status?.value as string | undefined);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const isModified = useMemo(() => Object.values(fields || {}).some((field: any) => field && typeof field === "object" && field.value !== field.initialValue), [fields]);
  if (!id) return null;

  const run = async (action: string, label: string) => {
    setOpen(false);
    if (isModified) {
      toggleModal(unsavedModal);
      return;
    }
    setBusy(true);
    const toastId = toast.loading(`${label}...`);
    try {
      const res = await fetch(`${config.serverURL || ""}${config.routes.api}/subscriptions/${id}/admin-action`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "The subscription could not be changed");
      toast.success(`${label}: done`, { id: toastId });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The subscription could not be changed", { id: toastId });
    } finally {
      setBusy(false);
    }
  };

  const options = [
    status === "paused" || status === "waiting_payment" || status === "waiting_authentication" ? { action: "resume", label: "Resume", desc: "Renews again on its date (tomorrow when the date went by)" } : null,
    status !== "paused" ? { action: "pause", label: "Pause", desc: "Stops renewing until resumed" } : null,
    status === "active" || status === "paused" ? { action: "skip", label: "Skip the next delivery", desc: "Moves the next renewal one period on" } : null,
  ].filter(Boolean) as { action: string; label: string; desc: string }[];

  if (status === "cancelled") return null;

  return (
    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
      <button
        type="button"
        className={`btn btn--icon-style-without-border btn--size-medium btn--withoutPopup btn--style-secondary ${busy ? "btn--disabled" : ""}`}
        onClick={(e) => {
          e.preventDefault();
          setOpen(!open);
        }}
        disabled={busy}
        style={{ marginRight: "8px" }}
      >
        <span className="btn__content">
          Subscription{" "}
          <svg className="icon icon--chevron" height="100%" viewBox="0 0 20 20" width="100%" xmlns="http://www.w3.org/2000/svg">
            <path className="stroke" d="M14 8L10 12L6 8" strokeLinecap="square" />
          </svg>
        </span>
      </button>

      {open && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 90 }} onClick={() => setOpen(false)} />
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 5px)",
              right: 0,
              backgroundColor: "var(--theme-elevation-100)",
              border: "1px solid var(--theme-elevation-200)",
              borderRadius: "4px",
              boxShadow: "0 5px 15px rgba(0,0,0,0.1)",
              width: "260px",
              zIndex: 100,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {options.map((option) => (
              <MenuOption key={option.action} label={option.label} desc={option.desc} onClick={() => run(option.action, option.label)} />
            ))}
            <MenuOption
              label="Cancel the subscription"
              desc="Stops it for good, removes the saved card at the provider and emails the customer"
              danger
              onClick={() => {
                setOpen(false);
                toggleModal(cancelModal);
              }}
            />
          </div>
        </>
      )}

      <Modal slug={cancelModal} className="modal-dialog" style={{ display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div style={{ padding: "40px", maxWidth: "500px", backgroundColor: "var(--theme-elevation-100)", borderRadius: "4px" }}>
          <h2 style={{ marginBottom: "20px" }}>Cancel this subscription?</h2>
          <p style={{ marginBottom: "30px", lineHeight: "1.6" }}>It will not renew again, the card saved for it is removed at the payment provider, and the customer is emailed. This can't be undone; the customer would have to subscribe again.</p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <Button buttonStyle="secondary" onClick={() => toggleModal(cancelModal)}>
              Keep it
            </Button>
            <Button
              buttonStyle="error"
              onClick={() => {
                toggleModal(cancelModal);
                run("cancel", "Cancel the subscription");
              }}
            >
              Cancel the subscription
            </Button>
          </div>
        </div>
      </Modal>

      <Modal slug={unsavedModal} className="modal-dialog" style={{ display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div style={{ padding: "40px", maxWidth: "500px", backgroundColor: "var(--theme-elevation-100)", borderRadius: "4px" }}>
          <h2 style={{ marginBottom: "20px" }}>Unsaved changes</h2>
          <p style={{ marginBottom: "30px", lineHeight: "1.6" }}>Please save the subscription first, so your changes are not lost.</p>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button buttonStyle="primary" onClick={() => toggleModal(unsavedModal)}>
              OK
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

const MenuOption = ({ label, desc, onClick, danger }: { label: string; desc: string; onClick: () => void; danger?: boolean }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    style={{ textAlign: "left", background: "none", border: "none", padding: "10px 12px", cursor: "pointer", width: "100%", borderBottom: "1px solid var(--theme-elevation-150)", display: "flex", flexDirection: "column" }}
    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--theme-elevation-150)")}
    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
  >
    <span style={{ fontWeight: 600, fontSize: "1rem", color: danger ? "var(--theme-error-500)" : undefined }}>{label}</span>
    <span style={{ fontSize: "0.9rem", opacity: 0.7, whiteSpace: "normal", display: "block", lineHeight: 1.2 }}>{desc}</span>
  </button>
);
