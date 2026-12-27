"use client";

import React, { useEffect, useState } from "react";
import { SelectInput, useField, useFormFields, useTranslation } from "@payloadcms/ui";
import { getTranslation } from "@payloadcms/translations";
import { adminKey } from "@/amerta/i18n/admin";

type Options = {
  saved: boolean;
  email?: string;
  properties?: { id: string; name: string; account: string }[];
  sites?: string[];
  autoProperty?: string | null;
  autoSite?: string | null;
  propertiesError?: string;
  sitesError?: string;
};

const AUTO = "auto";
let asked: { email: string; answer: Promise<Options> } | null = null;
/** Both lists come from one question to Google, asked once per saved key. */
const load = (email: string) => {
  if (!asked || asked.email !== email) {
    asked = { email, answer: fetch("/api/globals/settings/google-options", { credentials: "include" }).then((res) => res.json()) };
  }
  return asked.answer;
};

/**
 * Settings → Google: the Analytics property, or the Search Console site, chosen from the ones the saved
 * service account key can see. "Automatic" (nothing stored) takes the one of the store's own domain.
 */
export const GoogleChoiceField: React.FC<{ path: string; kind: "property" | "site"; field?: { label?: any } }> = ({ path, kind, field }) => {
  const { t, i18n } = useTranslation();
  const { value, setValue } = useField<string>({ path });
  const email = useFormFields(([fields]) => fields.googleCredentialsEmail?.value as string | undefined);
  const [options, setOptions] = useState<Options | null>(null);

  useEffect(() => {
    let stale = false;
    setOptions(null);
    if (!email) return;
    load(email)
      .then((answer) => !stale && setOptions(answer))
      .catch(() => !stale && setOptions({ saved: true, propertiesError: t(adminKey("googleChoice_unreachable")), sitesError: t(adminKey("googleChoice_unreachable")) }));
    return () => {
      stale = true;
    };
  }, [email]);

  const isProperty = kind === "property";
  const label = (field?.label && getTranslation(field.label, i18n)) || t(adminKey(isProperty ? "googleChoice_propertyLabel" : "googleChoice_siteLabel"));
  const where = t(adminKey(isProperty ? "googleChoice_whereProperty" : "googleChoice_whereSite"));

  if (!email) return <SelectInput path={path} name={path} label={label} options={[]} value="" readOnly placeholder={t(adminKey("googleChoice_saveKeyFirst"))} description={t(adminKey("googleChoice_saveKeyFirstHint"))} />;
  if (!options) return <SelectInput path={path} name={path} label={label} options={[]} value="" readOnly placeholder={t(adminKey("googleChoice_loading"))} />;

  const error = isProperty ? options.propertiesError : options.sitesError;
  const list = isProperty ? (options.properties || []).map((property) => ({ value: property.id, label: `${property.name || property.id}${property.account ? ` (${property.account})` : ""}` })) : (options.sites || []).map((site) => ({ value: site, label: site.replace(/^sc-domain:/, "") }));
  const auto = isProperty ? options.autoProperty : options.autoSite;
  const autoLabel = list.find((option) => option.value === auto)?.label;
  const choices = [{ value: AUTO, label: autoLabel ? t(adminKey("googleChoice_automaticWith"), { name: autoLabel }) : t(adminKey("common_automatic")) }, ...list];
  if (value && !list.some((option) => option.value === value)) choices.push({ value, label: value });

  const description = error
    ? t(adminKey("googleChoice_listError"), { error })
    : list.length === 0
      ? t(adminKey("googleChoice_noneVisible"), { email, where })
      : auto
        ? t(adminKey("googleChoice_automaticHint"))
        : t(adminKey("googleChoice_chooseHint"));

  return <SelectInput path={path} name={path} label={label} options={choices} value={value || AUTO} isClearable={false} onChange={(option: any) => setValue(option?.value && option.value !== AUTO ? option.value : "")} description={description} />;
};
