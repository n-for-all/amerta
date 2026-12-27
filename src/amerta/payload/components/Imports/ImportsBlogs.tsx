"use client";
import React, { useState } from "react";
import { Button } from "@payloadcms/ui/elements/Button";
import { getAdminApiURL } from "@/amerta/utilities/getAdminURL";
import { useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";

export const ImportBlogs = () => {
  const [logs, setLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const { t } = useTranslation();
  const [uploadProgress, setUploadProgress] = useState(0); // State for progress

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setUploadProgress(0);
    setLogs([t(adminKey("imports_readingFile")), t(adminKey("imports_startingUpload"))]);

    const formData = new FormData();
    formData.append("file", file);

    // Use XMLHttpRequest to track upload progress
    const xhr = new XMLHttpRequest();
    xhr.open("POST", getAdminApiURL("/import-wp-xml"), true);

    // Track Progress
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percentComplete = Math.round((event.loaded / event.total) * 100);
        setUploadProgress(percentComplete);

        if (percentComplete === 100) {
          setLogs((prev) => [...prev, t(adminKey("imports_uploadDone"))]);
        }
      }
    };

    // Handle Response
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText);
          if (json.logs) {
            setLogs(json.logs);
          } else if (json.error) {
            setLogs((prev) => [...prev, t(adminKey("imports_error"), { error: json.error })]);
          }
        } catch (error: any) {
          setLogs((prev) => [...prev, t(adminKey("imports_badResponse"), { error: error.message })]);
        }
      } else {
        setLogs((prev) => [...prev, t(adminKey("imports_serverError"), { error: xhr.statusText })]);
      }
      setLoading(false);
    };

    // Handle Network Errors
    xhr.onerror = () => {
      setLogs((prev) => [...prev, t(adminKey("imports_cannotConnect"))]);
      setLoading(false);
    };

    xhr.send(formData);
  };

  return (
    <div>
      <h1 style={{ marginBottom: "20px" }}>{t(adminKey("imports_wpTitle"))}</h1>
      <p style={{ marginBottom: "40px", maxWidth: "600px", color: "#888" }}>{t(adminKey("imports_wpText"))}</p>

      <input type="file" accept=".xml" onChange={handleUpload} style={{ display: "none" }} id="wp-file-upload" disabled={loading} />

      <div style={{ display: "flex", alignItems: "center", gap: "20px", marginBottom: "20px" }}>
        <label htmlFor="wp-file-upload">
          <Button size="large" onClick={() => document.getElementById("wp-file-upload")?.click()} disabled={loading}>
            {loading ? t(adminKey("imports_processing")) : t(adminKey("imports_selectXml"))}
          </Button>
        </label>

        {/* Progress Bar Container */}
        {loading && (
          <div style={{ flex: 1, maxWidth: "300px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: "5px",
                fontSize: "12px",
                color: "#888",
              }}
            >
              <span>{uploadProgress < 100 ? t(adminKey("imports_uploadingShort")) : t(adminKey("imports_processing"))}</span>
              <span>{uploadProgress}%</span>
            </div>
            <div
              style={{
                width: "100%",
                height: "8px",
                background: "#333",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${uploadProgress}%`,
                  height: "100%",
                  background: uploadProgress < 100 ? "#0069ff" : "#00ff88", // Blue while uploading, Green when done
                  transition: "width 0.2s ease",
                }}
              />
            </div>
          </div>
        )}
      </div>

      {logs && logs.length ? (
        <div
          style={{
            marginTop: "20px",
            background: "#111",
            padding: "15px",
            borderRadius: "8px",
            height: "400px",
            overflowY: "auto",
            fontFamily: "monospace",
            fontSize: "12px",
            color: "#0f0", // Matrix green for logs
            whiteSpace: "pre-wrap",
          }}
        >
          {logs.map((l, i) => (
            <div key={i} style={{ marginBottom: "4px", borderBottom: "1px solid #222" }}>
              {l}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};
