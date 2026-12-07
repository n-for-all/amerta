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

/** At the foot of the admin menu: Amerta and the version this site runs. */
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
    </div>
  );
};
