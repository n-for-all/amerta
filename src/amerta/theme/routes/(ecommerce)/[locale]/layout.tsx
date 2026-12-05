import { Metadata } from "next";
import DefaultLayout from "@/amerta/theme/routes/(ecommerce)/(default)/layout";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { Settings } from "@/payload-types";
import { getCachedGlobal } from "@/amerta/utilities/getGlobals";
import { Config } from "payload";
import { DEFAULT_LOCALE, LocaleCode } from "@/amerta/localization/locales";
import { redirect } from "next/navigation";

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const settings: Settings = await getCachedGlobal("settings" as keyof Config["globals"], 1)();
  // The languages turned on in Settings, Localization; the main language is always on, as in the admin
  const locales: LocaleCode[] = [DEFAULT_LOCALE, ...((settings.locales as LocaleCode[]) || [])];
  if (!locales.includes(locale as LocaleCode)) {
    redirect(`/`);
  }

  return <DefaultLayout locale={locale}>{children}</DefaultLayout>;
}

export const metadata: Metadata = {
  metadataBase: new URL(getServerSideURL()),
  openGraph: {},
};
