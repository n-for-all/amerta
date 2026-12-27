"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, toast, useConfig, useDocumentInfo, useFormFields, useRowLabel, useTranslation } from "@payloadcms/ui";
import { adminKey, type AdminKey } from "@/amerta/i18n/admin";
import { Copy, Pause, Play, RefreshCw, Square } from "lucide-react";

// Same address as the admin page (no serverURL in front), so the admin's sign-in cookie always goes with it
const useApi = () => {
  const { config } = useConfig();
  return config.routes?.api || "/api";
};

// Payload's own "success" pill is blue, so these are drawn here: same size and corners, green / amber / red
const TONES = {
  green: { background: "rgba(34, 197, 94, 0.15)", color: "#15803d" },
  amber: { background: "rgba(245, 158, 11, 0.18)", color: "#b45309" },
  red: { background: "rgba(239, 68, 68, 0.15)", color: "#b91c1c" },
};
const STATUS_STYLE: Record<string, { key: AdminKey; tone: keyof typeof TONES }> = {
  active: { key: "cron_statusActive", tone: "green" },
  paused: { key: "cron_statusPaused", tone: "amber" },
  stopped: { key: "cron_statusStopped", tone: "red" },
  off: { key: "cron_statusOff", tone: "red" },
};

/** The Status column of the Cron Jobs list: green Active, amber Paused, red Stopped / Off in settings */
export const StatusCell: React.FC<{ cellData?: string }> = ({ cellData }) => {
  const { t } = useTranslation();
  const style = cellData ? STATUS_STYLE[cellData] : undefined;
  if (!style) return <span>{cellData || ""}</span>;
  return <span style={{ ...TONES[style.tone], display: "inline-block", padding: "2px 8px", borderRadius: 4, fontSize: 13, lineHeight: "18px", whiteSpace: "nowrap" }}>{t(adminKey(style.key))}</span>;
};

/** On a job's page: Run now, Pause / Resume, Stop */
export const JobControls: React.FC = () => {
  const { id } = useDocumentInfo();
  const api = useApi();
  const router = useRouter();
  const status = useFormFields(([fields]) => fields?.status?.value as string | undefined);
  const running = useFormFields(([fields]) => !!fields?.runningSince?.value);
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const act = useCallback(
    async (action: "run" | "pause" | "resume" | "stop") => {
      if (!id) return;
      setBusy(true);
      try {
        const res = await fetch(`${api}/cron-jobs/${id}/control`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || t(adminKey("common_somethingWentWrong")));
        toast.success(data.message || t(adminKey("common_saved")));
        // A run takes a moment; refresh now and again shortly so the log shows it
        router.refresh();
        if (action === "run") setTimeout(() => router.refresh(), 4000);
      } catch (e: any) {
        toast.error(e?.message || t(adminKey("common_somethingWentWrong")));
      } finally {
        setBusy(false);
      }
    },
    [api, id, router, t],
  );

  if (!id) return null;
  const tr = (key: AdminKey) => t(adminKey(key));
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", marginRight: 8 }}>
      {status === "off" && <span style={{ color: "var(--theme-elevation-500)", maxWidth: 420 }}>{tr("cron_offNote")}</span>}
      <Button buttonStyle="secondary" size="medium" margin={false} disabled={busy} onClick={() => act("run")} icon={<Play size={14} />} iconPosition="left">
        {tr("cron_runNow")}
      </Button>
      {status === "active" && (
        <Button buttonStyle="secondary" size="medium" margin={false} disabled={busy} onClick={() => act("pause")} icon={<Pause size={14} />} iconPosition="left">
          {tr("cron_pause")}
        </Button>
      )}
      {(status === "paused" || status === "stopped") && (
        <Button buttonStyle="secondary" size="medium" margin={false} disabled={busy} onClick={() => act("resume")} icon={<RefreshCw size={14} />} iconPosition="left">
          {tr("cron_resume")}
        </Button>
      )}
      {(running || status === "active") && (
        <Button buttonStyle="secondary" size="medium" margin={false} disabled={busy} onClick={() => act("stop")} icon={<Square size={14} />} iconPosition="left">
          {tr("cron_stop")}
        </Button>
      )}
    </div>
  );
};

type RunnerSettings = { runner: "builtin" | "server"; pausedAll: boolean; key: string; url: string; lastServerCallAt: string | null };

/** On the Cron Jobs list, under the search bar: how jobs are run, Pause all, and the line for the server's crontab */
export const CronJobsHeader: React.FC = () => {
  const api = useApi();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const tr = (key: AdminKey, values?: Record<string, unknown>) => t(adminKey(key), values as any);
  const [settings, setSettings] = useState<RunnerSettings | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (body?: Record<string, unknown>) => {
      setBusy(true);
      try {
        const res = await fetch(`${api}/cron-jobs/runner-settings`, { method: body ? "POST" : "GET", credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || t(adminKey("cron_loadFailed")));
        setSettings(data);
        if (body) {
          toast.success(t(adminKey("common_saved")));
          router.refresh();
        }
      } catch (e: any) {
        toast.error(e?.message || t(adminKey("cron_loadFailed")));
      } finally {
        setBusy(false);
      }
    },
    [api, router, t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (!settings) return null;
  const cronLine = `* * * * * curl -fsS --max-time 300 "${settings.url}" > /dev/null 2>&1`;
  const copy = async () => {
    await navigator.clipboard.writeText(cronLine);
    toast.success(tr("common_copied"));
  };
  const muted = { color: "var(--theme-elevation-500)" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: "var(--base)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
          <span style={muted}>{tr("cron_runBy")}</span>
          <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
            <input type="radio" name="cron-runner" checked={settings.runner === "builtin"} disabled={busy} onChange={() => load({ runner: "builtin" })} />
            {tr("cron_runnerBuiltin")}
          </label>
          <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
            <input type="radio" name="cron-runner" checked={settings.runner === "server"} disabled={busy} onChange={() => load({ runner: "server" })} />
            {tr("cron_runnerServer")}
          </label>
        </div>
        <Button buttonStyle={settings.pausedAll ? "primary" : "pill"} size="small" margin={false} disabled={busy} onClick={() => load({ pausedAll: !settings.pausedAll })} icon={settings.pausedAll ? <Play size={14} /> : <Pause size={14} />} iconPosition="left">
          {settings.pausedAll ? tr("cron_resumeAll") : tr("cron_pauseAll")}
        </Button>
      </div>

      {settings.pausedAll && <div style={{ color: "var(--theme-warning-600, #b45309)" }}>{tr("cron_allPausedNote")}</div>}

      {settings.runner === "server" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={muted}>{tr("cron_serverNote")}</div>
          <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
            <code style={{ flex: 1, padding: "8px 10px", background: "var(--theme-elevation-50)", borderRadius: 4, overflowX: "auto", whiteSpace: "nowrap", fontSize: 12 }}>{cronLine}</code>
            <Button buttonStyle="pill" size="small" margin={false} onClick={copy} icon={<Copy size={14} />} iconPosition="left">
              {tr("common_copy")}
            </Button>
          </div>
          <div style={{ display: "flex", gap: 16, alignItems: "center", fontSize: 12, ...muted }}>
            <span>{settings.lastServerCallAt ? tr("cron_lastServerCall", { when: new Date(settings.lastServerCallAt).toLocaleString(i18n.language) }) : tr("cron_noServerCall")}</span>
            <button type="button" disabled={busy} onClick={() => load({ newKey: true })} style={{ background: "none", border: 0, padding: 0, color: "var(--theme-elevation-600)", textDecoration: "underline", cursor: "pointer", fontSize: 12 }}>
              {tr("cron_newKey")}
            </button>
            <span>{tr("cron_newKeyNote")}</span>
          </div>
        </div>
      )}
    </div>
  );
};

/** A run's log line: "Order #1234: Sent" */
export const RunItemLabel: React.FC = () => {
  const { data } = useRowLabel<{ label?: string; result?: string }>();
  const { t } = useTranslation();
  return <span>{[data?.label, data?.result].filter(Boolean).join(": ") || t(adminKey("cron_item"))}</span>;
};
