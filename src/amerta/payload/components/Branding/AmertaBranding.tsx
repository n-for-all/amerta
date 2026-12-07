import React from "react";
import { version } from "../../../../../package.json";

const badge: React.CSSProperties = {
  textDecoration: "none",
  color: "inherit",
  display: "flex",
  alignItems: "center",
  gap: "6px",
  border: "1px solid var(--theme-elevation-150)",
  borderRadius: "var(--style-radius-s)",
  padding: "3px 6px",
};

/** At the foot of the admin menu: Amerta, the version this site runs, and its source. */
export const AmertaBranding: React.FC = () => {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 600, color: "var(--theme-elevation-800)" }}>
      <a href="https://amerta.io" target="_blank" rel="noopener noreferrer" style={badge} title={`Amerta ${version}`}>
        <svg height="14" width="14" viewBox="0 0 88 88" fill="currentColor" aria-hidden>
          <g transform="translate(0 11.5)">
            <path d="M30.89 47.01 47.39.02H64.8L87.78 65.5H72.79L62.5 33.63c-1.27-4.17-2.57-8.48-3.89-12.93-1.33-4.45-2.77-9.49-4.32-15.13H58c-1.59 5.64-3.05 10.68-4.4 15.13-1.34 4.45-2.67 8.76-3.98 12.93L39 65.5 30.89 47.01Zm8.11 4.23V40.41h34.21v10.83H39Z" />
            <polygon fill="#0891B2" points="39 0 24.5 0 6.45 47.53 13.5 65.5 28.5 65.5 21 47.5" />
            <circle cx="10" cy="46.5" r="10" />
          </g>
        </svg>
        <span>Amerta</span>
        <span style={{ fontWeight: 400, color: "var(--theme-elevation-500)" }}>v{version}</span>
      </a>
      <a href="https://github.com/n-for-all/amerta" target="_blank" rel="noopener noreferrer" style={badge} aria-label="Amerta on GitHub" title="Amerta on GitHub">
        <svg height="14" width="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
      </a>
    </div>
  );
};
