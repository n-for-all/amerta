// amerta/fields/Integrations/N8NTestButton.tsx
"use client";
import React, { useState } from "react";
import { useFormFields, Button, Modal, useModal, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";

const modalSlug = "n8n-result-modal";

export const N8NTestButton: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; data?: any; error?: string } | null>(null);
  const { toggleModal } = useModal();
  const { t } = useTranslation();

  const orderField = useFormFields(([fields]) => fields.testOrder);
  const orderId = orderField?.value;

  const handleSendTest = async () => {
    if (!orderId) return alert(t(adminKey("n8nTest_selectOrder")));

    setLoading(true);
    try {
      const res = await fetch("/api/globals/integrations/test-n8n", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });

      const data = await res.json();
      setResult({
        success: res.ok,
        data: data, // Full details from your endpoint/n8n
        error: res.ok ? null : data.error || t(adminKey("n8nTest_connectFailed")),
      });

      toggleModal(modalSlug);
    } catch (e) {
      setResult({ success: false, error: t(adminKey("n8nTest_networkError")) });
      toggleModal(modalSlug);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ marginTop: "20px" }}>
      <Button buttonStyle="primary" onClick={handleSendTest} disabled={loading || !orderId}>
        {loading ? t(adminKey("n8nTest_processing")) : t(adminKey("n8nTest_send"))}
      </Button>

      <Modal
        slug={modalSlug}
        className="modal-dialog"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "rgba(0,0,0,0.8)",
          zIndex: 9999,
        }}
      >
        <div
          style={{
            padding: "30px",
            width: "90vw",
            maxWidth: "600px",
            backgroundColor: "var(--theme-elevation-100)",
            borderRadius: "4px",
            maxHeight: "80vh",
            overflowY: "auto",
          }}
        >
          <h2
            style={{
              marginBottom: "15px",
              color: result?.success ? "var(--theme-success-500)" : "var(--theme-error-500)",
            }}
          >
            {result?.success ? t(adminKey("n8nTest_sent")) : t(adminKey("n8nTest_error"))}
          </h2>

          <div style={{ marginBottom: "20px" }}>{result?.success ? <p>{t(adminKey("n8nTest_sentText"))}</p> : <p>{t(adminKey("n8nTest_errorText"))}</p>}</div>

          <pre
            style={{
              padding: "15px",
              backgroundColor: "var(--theme-elevation-50)",
              borderRadius: "4px",
              fontSize: "12px",
              overflowX: "auto",
              border: "1px solid var(--theme-elevation-200)",
              color: "var(--theme-text)",
            }}
          >
            {JSON.stringify(result?.data || result?.error, null, 2)}
          </pre>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "25px" }}>
            <Button buttonStyle="secondary" onClick={() => toggleModal(modalSlug)}>
              {t("general:close")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
