"use client";
import React, { useState } from "react";
import { Button } from "@payloadcms/ui/elements/Button";
import { getAdminApiURL } from "@/amerta/utilities/getAdminURL";
import { useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";

export const ImportProductsClient = () => {
  const [logs, setLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const { t } = useTranslation();

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setLogs([t(adminKey("imports_uploading"))]);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(getAdminApiURL("/import-woo-products"), {
        method: "POST",
        body: formData,
      });
      const json = await res.json();

      if (json.logs) {
        setLogs(json.logs);
      } else if (json.error) {
        setLogs([t(adminKey("imports_error"), { error: json.error })]);
      }
    } catch {
      setLogs([t(adminKey("imports_cannotConnect"))]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 style={{ marginBottom: "20px" }}>{t(adminKey("imports_wooTitle"))}</h1>
      <p style={{ marginBottom: "40px", maxWidth: "600px", color: "#888" }}>{t(adminKey("imports_wooText"))}</p>

      <input type="file" accept=".csv" onChange={handleUpload} style={{ display: "none" }} id="file-upload" disabled={loading} />
      <label htmlFor="file-upload">
        <Button size="large" onClick={() => document.getElementById("file-upload")?.click()} disabled={loading}>
          {loading ? t(adminKey("imports_processingOnServer")) : t(adminKey("imports_selectCsv"))}
        </Button>
      </label>

      {logs && logs.length ? (
        <div style={{ marginTop: "20px", background: "#111", padding: "15px", height: "300px", overflowY: "auto", fontFamily: "monospace", fontSize: "12px", color: "#ccc" }}>
          {logs.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
};
