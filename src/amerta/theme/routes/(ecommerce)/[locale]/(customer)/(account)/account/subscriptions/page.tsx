import { Metadata } from "next";
import { getMeCustomer } from "@/amerta/utilities/getMeCustomer";
import AccountSubscriptions from "@/amerta/theme/components/Account/Subscriptions";
import { getURL } from "@/amerta/utilities/getURL";
import { createTranslator } from "@/amerta/core/utilities/translation";

export default async function Subscriptions({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const __ = await createTranslator(locale);
  await getMeCustomer({
    nullUserRedirect: `${getURL("/login", locale)}?redirect=${encodeURIComponent(getURL("/account/subscriptions", locale))}`,
  });

  return (
    <div className="container px-4 py-10 mx-auto space-y-8 md:px-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{__("My Subscriptions")}</h1>
        <p className="mt-2 text-sm text-gray-500 text-muted-foreground">{__("Skip a delivery, pause, change what and how often, or cancel.")}</p>
      </div>
      <AccountSubscriptions />
    </div>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const __ = await createTranslator(locale);
  return { title: __("My Subscriptions"), robots: { index: false, follow: false } };
}
