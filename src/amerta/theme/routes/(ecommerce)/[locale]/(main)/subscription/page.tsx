import { Metadata } from "next";
import SubscriptionLink from "@/amerta/theme/components/SubscriptionLink";
import { createTranslator } from "@/amerta/core/utilities/translation";

/** Where the links of the subscription emails open: they work without signing in */
export default async function SubscriptionLinkPage({ searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <div className="px-4 pt-10 pb-16 mx-auto md:pt-16 max-w-7xl">
      <SubscriptionLink token={token || ""} />
    </div>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const __ = await createTranslator(locale);
  return { title: __("Your subscription"), robots: { index: false, follow: false } };
}
