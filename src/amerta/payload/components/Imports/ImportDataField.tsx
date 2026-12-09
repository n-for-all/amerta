"use client";

import React, { useState } from "react";
import { SelectInput } from "@payloadcms/ui";
import { ImportSampleDataTabs } from "./ImportSampleDataTabs";
import { ImportTabs } from "./ImportTabs";
import { ImportShopifyDataClient } from "./ImportShopifyDataClient";

const SOURCES = [
  { value: "sample", label: "Sample Data" },
  { value: "woocommerce", label: "WooCommerce" },
  { value: "shopify", label: "Shopify" },
];

/**
 * Ecommerce → Settings → Import Data: the three imports (sample data, WooCommerce, Shopify) in one place.
 * Nothing here is saved with the settings; each import runs on its own button.
 */
export const ImportDataField: React.FC = () => {
  const [source, setSource] = useState("sample");
  return (
    <div style={{ maxWidth: 800 }}>
      <div style={{ maxWidth: 320, marginBottom: "calc(var(--base) * 1.5)" }}>
        <SelectInput path="importSource" name="importSource" label="Import from" options={SOURCES} value={source} isClearable={false} onChange={(option: any) => setSource(option?.value || "sample")} />
      </div>
      {source === "sample" && <ImportSampleDataTabs />}
      {source === "woocommerce" && <ImportTabs />}
      {source === "shopify" && <ImportShopifyDataClient />}
    </div>
  );
};
