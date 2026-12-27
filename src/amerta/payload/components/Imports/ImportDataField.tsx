"use client";

import React, { useState } from "react";
import { SelectInput, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import { ImportSampleDataTabs } from "./ImportSampleDataTabs";
import { ImportTabs } from "./ImportTabs";
import { ImportShopifyDataClient } from "./ImportShopifyDataClient";


/**
 * Ecommerce → Settings → Import Data: the three imports (sample data, WooCommerce, Shopify) in one place.
 * Nothing here is saved with the settings; each import runs on its own button.
 */
export const ImportDataField: React.FC = () => {
  const [source, setSource] = useState("sample");
  const { t } = useTranslation();
  const SOURCES = [
    { value: "sample", label: t(adminKey("imports_sampleData")) },
    { value: "woocommerce", label: "WooCommerce" },
    { value: "shopify", label: "Shopify" },
  ];
  return (
    <div style={{ maxWidth: 800 }}>
      <div style={{ maxWidth: 320, marginBottom: "calc(var(--base) * 1.5)" }}>
        <SelectInput path="importSource" name="importSource" label={t(adminKey("imports_from"))} options={SOURCES} value={source} isClearable={false} onChange={(option: any) => setSource(option?.value || "sample")} />
      </div>
      {source === "sample" && <ImportSampleDataTabs />}
      {source === "woocommerce" && <ImportTabs />}
      {source === "shopify" && <ImportShopifyDataClient />}
    </div>
  );
};
