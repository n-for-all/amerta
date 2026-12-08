"use client";

import { Button, useConfig } from "@payloadcms/ui";
import { useSearchParams } from "next/navigation";
import React from "react";

/** Form Submissions list: downloads the submissions the list shows (its filters applied, every page) as a CSV file. */
export const ExportSubmissionsButton: React.FC = () => {
  const { config } = useConfig();
  const params = useSearchParams();
  const kept = new URLSearchParams();
  params.forEach((value, key) => {
    if (key.startsWith("where")) kept.append(key, value);
  });
  const query = kept.toString();
  return (
    <Button buttonStyle="pill" size="small" el="anchor" url={`${config.serverURL}${config.routes.api}/form-submissions/export${query ? `?${query}` : ""}`}>
      Export CSV
    </Button>
  );
};
