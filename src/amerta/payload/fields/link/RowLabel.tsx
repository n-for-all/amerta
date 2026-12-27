"use client";
import { RowLabelProps, useRowLabel, useTranslation, useWatchForm } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";

export const RowLabel: React.FC<RowLabelProps> = () => {
  const data = useRowLabel<any>();
  const { t } = useTranslation();

  const label = data?.data?.link?.label ? `${data?.data?.link?.label || t(adminKey("link_noLabel"))} (${data?.data?.link?.type})` : `${t(adminKey("label_link"))} ${data.rowNumber !== undefined ? "#" + (data.rowNumber + 1) : ""}`;

  return <div>{label}</div>;
};

export const Label = (props: any) => {
  const { path, parentPath, field } = props;
  const { getDataByPath } = useWatchForm();
  const { t } = useTranslation();
  const value = getDataByPath<any>(parentPath! + "." + field?.fields[0]?.name); // 'link' group data

  const linkType = value?.type;
  const url = value?.url;
  const reference = value?.reference;
  const label = value?.label;

  const getDynamicLabel = () => {
    if (linkType === "custom" && url) {
      const displayUrl = url.length > 30 ? `${url.substring(0, 30)}...` : url;
      return `(${displayUrl.substring(0, 50)})`;
    }

    if (linkType === "reference") {
      if (reference) {
        const refValue = reference.value;

        if (Array.isArray(refValue)) {
          return `(${t(adminKey("link_documentsSelected"), { count: refValue.length })})`;
        }

        if (typeof refValue === "object" && refValue !== null && "id" in refValue) {
          return `(${refValue.id})`;
        }

        if (typeof refValue === "string") {
          return `(${refValue})`;
        }
      }
      return (
        <span
          style={{
            marginLeft: "10px",
            fontSize: "0.9rem",
            padding: "2px 6px",
            backgroundColor: "#cd931eff",
            borderRadius: "4px",
            color: "#fff",
          }}
        >
          {t(adminKey("link_notSet"))}
        </span>
      );
    }

    return "";
  };

  const fieldLabel = field.fields[0]?.label || field.fields[0]?.name || t(adminKey("label_link"));

  return (
    <span style={{ fontWeight: "600" }}>
      {label && String(label).trim() != "" ? String(label) : fieldLabel} {getDynamicLabel()}
      {linkType && (
        <span
          style={{
            marginLeft: "10px",
            fontSize: "0.9rem",
            padding: "2px 6px",
            backgroundColor: linkType === "custom" ? "#f0f0f0" : "#c4e2f0ff",
            borderRadius: "4px",
            color: "#333",
          }}
        >
          {linkType === "custom" ? t(adminKey("link_customType")) : t(adminKey("link_referenceType"))}
        </span>
      )}
    </span>
  );
};
