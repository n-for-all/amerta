"use client";

import { NumberField, usePayloadAPI, useTranslation } from "@payloadcms/ui";
import { getTranslation } from "@payloadcms/translations";
import { adminKey } from "@/amerta/i18n/admin";

import "./index.css";
import { useState } from "react";
import { Currency, SalesChannel } from "@/payload-types";

const Price = (props) => {
  const { label, required = false } = props.field;
  const { t, i18n } = useTranslation();
  const [{ data, isError, isLoading }] = usePayloadAPI("/api/sales-channel?where[isDefault][equals]=true&where[enabled][equals]=1&limit=1&depth=2");
  const [value, setValue] = useState(props.field.value || "");

  if (isLoading) {
    return <div>{t(adminKey("ui_loading"))}</div>;
  }

  if (isError) {
    return <div>{t(adminKey("price_errorChannel"))}</div>;
  }

  if (!data || !data.docs || data.docs.length === 0) {
    return <div>{t(adminKey("price_noDefaultChannel"))}</div>;
  }

  const salesChannel: SalesChannel = data.docs[0];

  // Get default currency from the sales channel
  const defaultCurrency = salesChannel.currencies?.find((curr) => curr.isDefault);

  if (!defaultCurrency || !defaultCurrency.currency) {
    return <div>{t(adminKey("price_noDefaultCurrency"))}</div>;
  }

  const currency: Currency | null = typeof defaultCurrency.currency === "string" ? null : defaultCurrency.currency;
  if (!currency) {
    return <div>{t(adminKey("price_noCurrencyData"))}</div>;
  }

  return (
    <div className="field-type text" style={{ flex: "1 1 auto" }}>
      {label ? (
        <span className="field-label">
          {getTranslation(label, i18n)}
          {required ? <span className="required">*</span> : ""}
        </span>
      ) : null}
      <div className="field-price__with-currency">
        <span>{(currency as Currency)?.symbol}</span>
        <NumberField
          {...props}
          field={{
            ...props.field,
            label: false,
          }}
          value={value}
          onChange={(value) => {
            setValue(value);
          }}
        />
      </div>
    </div>
  );
};

export default Price;
