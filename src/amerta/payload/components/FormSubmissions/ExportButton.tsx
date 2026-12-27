"use client";

import { Button, useConfig, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import { useSearchParams } from "next/navigation";
import React from "react";

/** Form Submissions list: downloads the submissions the list shows (its filters applied, every page) as a CSV file. */
export const ExportSubmissionsButton: React.FC = () => {
  const { config } = useConfig();
  const { t } = useTranslation();
  const params = useSearchParams();
  const kept = new URLSearchParams();
  params.forEach((value, key) => {
    if (key.startsWith("where")) kept.append(key, value);
  });
  const query = kept.toString();
  return (
    <Button buttonStyle="pill" size="small" el="anchor" url={`${config.routes.api}/form-submissions/export${query ? `?${query}` : ""}`}>
      {t(adminKey("formSubmissions_exportCsv"))}
    </Button>
  );
};
