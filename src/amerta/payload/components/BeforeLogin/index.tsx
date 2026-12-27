import { Settings } from "@/payload-types";
import { getCachedGlobal } from "@/amerta/utilities/getGlobals";
import { at } from "@/amerta/i18n/admin";
import type { I18nClient } from "@payloadcms/translations";
import { Config } from "payload";
import React from "react";

const BeforeLogin = async ({ i18n }: { i18n?: I18nClient }) => {
  const settings: Settings = await getCachedGlobal("settings" as keyof Config["globals"], 1)();
  const name = settings?.siteTitle || "";
  return <h3 style={{ marginBottom: "1rem" }}>{i18n ? i18n.t("amerta:beforeLogin_welcome" as any, { name }) : at("beforeLogin_welcome", { name })}</h3>;
};

export default BeforeLogin;
