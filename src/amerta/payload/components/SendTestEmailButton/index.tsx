"use client";

import React, { useState } from "react";
import { useForm, useFormFields, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import styles from "./index.module.scss";
import { getAdminApiURL } from "@/amerta/utilities/getAdminURL";

export const SendTestEmailButton: React.FC = () => {
  const [testEmail, setTestEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const { getData } = useForm();
  const { t } = useTranslation();

  const smtpEnabled = useFormFields(([fields]) => fields.smtpEnabled?.value as boolean);

  const handleSendTestEmail = async () => {
    const formData = getData();

    if (!testEmail) {
      setMessage({ type: "error", text: t(adminKey("sendTestEmail_enterEmail")) });
      return;
    }

    if (!smtpEnabled) {
      setMessage({ type: "error", text: t(adminKey("sendTestEmail_smtpOff")) });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch(getAdminApiURL("/send-test-email"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          testEmail,

          smtpSettings: formData,
        }),
      });

      const result = await response.json();

      if (response.ok) {
        setMessage({ type: "success", text: t(adminKey("sendTestEmail_sent"), { email: testEmail }) });
        setTestEmail("");
      } else {
        setMessage({ type: "error", text: result.message || t(adminKey("sendTestEmail_failed")) });
      }
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : t(adminKey("sendTestEmail_error")) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.inputGroup}>
        <label htmlFor="testEmail" className={styles.label}>
          {t(adminKey("sendTestEmail_label"))}
        </label>
        <div className={styles.inputWrapper}>
          <input id="testEmail" type="email" placeholder={t(adminKey("sendTestEmail_placeholder"))} value={testEmail} onChange={(e) => setTestEmail(e.target.value)} disabled={loading || !smtpEnabled} className={styles.input} />
          <button type="button" onClick={handleSendTestEmail} disabled={loading || !smtpEnabled} className={styles.button}>
            {loading ? t(adminKey("sendTestEmail_sending")) : t(adminKey("sendTestEmail_label"))}
          </button>
        </div>
        <p className={styles.description}>{t(adminKey("sendTestEmail_hint"))}</p>
      </div>

      {message && <div className={`${styles.message} ${styles[message.type]}`}>{message.text}</div>}
    </div>
  );
};
