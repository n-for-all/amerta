"use client";
import { Banner, useConfig, useField, useFormFields, useTranslation } from "@payloadcms/ui";
import { getTranslation } from "@payloadcms/translations";
import { adminKey } from "@/amerta/i18n/admin";
import React, { useEffect, useState } from "react";
import { EmailTemplate } from "./EmailTemplate";
import { getDefaultEmailTemplateSettings } from "@/amerta/utilities/emails/getDefaultEmailTemplateSettings";

type Props = {
  path: string;
  label: any;
};

export const EmailBuilder: React.FC<Props> = ({ path, label }) => {
  const { value, setValue } = useField<any>({ path });
  const type = useFormFields(([fields]) => fields.type?.value);
  const { config } = useConfig();
  const { t, i18n } = useTranslation();
  // State to hold server settings
  const [serverSettings, setServerSettings] = useState<any>(null);

  // Fetch settings on mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const data = await getDefaultEmailTemplateSettings();
        setServerSettings(data);
      } catch (error) {
        console.error("Failed to load template settings", error);
      }
    };
    loadSettings();
  }, []);
  return (
    <div className="field-type email-builder" style={{ marginBottom: "20px" }}>
      <label className="field-label" style={{ marginBottom: "10px", display: "block", fontWeight: "bold" }}>
        {getTranslation(label, i18n)}
      </label>
      {type === "customer_login_code" && serverSettings && !serverSettings.settings?.emailCodeSettings?.enabled && (
        <Banner type="error">
          {t(adminKey("emailEditor_loginCodeOff"))} <a href={`${config.routes.admin}/globals/settings`}>{t(adminKey("emailEditor_loginCodeOffLink"))}</a>.
        </Banner>
      )}
      <textarea name={path} style={{ display: "none" }} value={value || ""} readOnly />
      <EmailTemplate value={value || ""} onValueChange={setValue} loading={false} settings={serverSettings} />
    </div>
  );
};
