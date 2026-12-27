/**
 * @module Collections/Pages/Admin
 * @title Row Label Component
 * @description This component renders a custom label for each row in the Pages collection admin interface. It displays the block name or type and indicates if the block is hidden on the frontend.
 */

"use client";
import { RowLabelProps, useRowLabel, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";

export const Label: React.FC<RowLabelProps> = () => {
  const { data, rowNumber } = useRowLabel<any>();
  const { t } = useTranslation();

  const isHidden = data?.hideOnFrontend;
  const originalLabel =
    data?.blockName ||
    (data?.blockType
      ? data.blockType
          .replace(/([A-Z])/g, " $1")
          .replace(/^./, (str: string) => str.toUpperCase())
      : t(adminKey("pages_blockNumber"), { number: rowNumber !== undefined ? rowNumber + 1 : "" }));

  return (
    <div
      style={{
        opacity: isHidden ? 0.6 : 1,
        color: isHidden ? "#888" : "inherit",
        display: "flex",
        alignItems: "center",
        gap: "6px",
      }}
    >
      {isHidden && <span>🚫</span>}
      <span style={{ fontWeight: 600 }}>{originalLabel}</span>
      {isHidden && <span style={{ fontSize: "0.8em", fontStyle: "italic" }}>{t(adminKey("pages_hiddenTag"))}</span>}
    </div>
  );
};
