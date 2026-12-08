"use client";

import React, { useEffect, useState } from "react";
import { SelectInput, useField, useFormFields } from "@payloadcms/ui";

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
export const GoogleChoiceField: React.FC<{ path: string; kind: "property" | "site"; field?: { label?: string } }> = ({ path, kind, field }) => {
  const { value, setValue } = useField<string>({ path });
  const email = useFormFields(([fields]) => fields.googleCredentialsEmail?.value as string | undefined);
  const [options, setOptions] = useState<Options | null>(null);

  useEffect(() => {
    let stale = false;
    setOptions(null);
    if (!email) return;
    load(email)
      .then((answer) => !stale && setOptions(answer))
      .catch(() => !stale && setOptions({ saved: true, propertiesError: "Google could not be reached.", sitesError: "Google could not be reached." }));
    return () => {
      stale = true;
    };
  }, [email]);

  const isProperty = kind === "property";
  const label = field?.label || (isProperty ? "Google Analytics property" : "Search Console site");
  const where = isProperty ? "as a Viewer in Google Analytics (Admin, Property access management)" : "as a user in Search Console (Settings, Users and permissions)";

  if (!email) return <SelectInput path={path} name={path} label={label} options={[]} value="" readOnly placeholder="Save the key first" description="Paste the key above and save. The list is then loaded from Google." />;
  if (!options) return <SelectInput path={path} name={path} label={label} options={[]} value="" readOnly placeholder="Loading from Google..." />;

  const error = isProperty ? options.propertiesError : options.sitesError;
  const list = isProperty ? (options.properties || []).map((property) => ({ value: property.id, label: `${property.name || property.id}${property.account ? ` (${property.account})` : ""}` })) : (options.sites || []).map((site) => ({ value: site, label: site.replace(/^sc-domain:/, "") }));
  const auto = isProperty ? options.autoProperty : options.autoSite;
  const autoLabel = list.find((option) => option.value === auto)?.label;
  const choices = [{ value: AUTO, label: autoLabel ? `Automatic: ${autoLabel}` : "Automatic" }, ...list];
  if (value && !list.some((option) => option.value === value)) choices.push({ value, label: value });

  const description = error
    ? `Google could not list them: ${error}`
    : list.length === 0
      ? `The key cannot see any yet. Add ${email} ${where}, then reload this page.`
      : auto
        ? "Automatic uses the one that belongs to this store's address."
        : "Choose the one for this store.";

  return <SelectInput path={path} name={path} label={label} options={choices} value={value || AUTO} isClearable={false} onChange={(option: any) => setValue(option?.value && option.value !== AUTO ? option.value : "")} description={description} />;
};
