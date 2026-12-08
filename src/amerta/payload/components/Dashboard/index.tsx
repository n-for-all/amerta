import React from "react";
import { redirect } from "next/navigation";
import { AdminViewServerProps } from "payload";
import DashboardStats from "./Ecommerce/Dashboard";
import { getAllSalesChannels } from "@/amerta/core/utilities/get-all-sales-channels";
import { needsOnboarding } from "@/amerta/globals/Settings/handlers/onboarding";
import { checkRole } from "@/amerta/access/checkRole";
import type { User } from "@/payload-types";

const baseClass = "before-dashboard";

const BeforeDashboard = async (props: Partial<AdminViewServerProps>) => {
  // A new store's administrator is taken to "Set up your store" first
  const req = props.initPageResult?.req;
  if (req?.user && req.user.collection === "users" && checkRole(["admin"], req.user as User)) {
    const settings = await req.payload.findGlobal({ slug: "settings" as any, depth: 0 }).catch(() => null);
    if (settings && needsOnboarding(settings)) redirect(`${req.payload.config.routes.admin.replace(/\/$/, "")}/onboarding`);
  }
  const salesChannels = await getAllSalesChannels();
  return (
    <div className={baseClass} style={{ height: "100%" }}>
      <DashboardStats salesChannels={salesChannels} />
    </div>
  );
};

export default BeforeDashboard;
