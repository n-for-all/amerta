"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavGroup, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import { getTranslation } from "@payloadcms/translations";

const baseClass = "nav";

export const AppsNav = ({ navPreferences, appsToRender }) => {
  const pathname = usePathname();
  const { i18n, t } = useTranslation();

  if (!appsToRender?.length) return null;

  return (
    <>
      <NavGroup isOpen={navPreferences?.groups?.["Apps"]?.open} label={t(adminKey("nav_apps"))}>
        {/* The active apps. Which apps are active is set in Ecommerce → Settings → Apps */}
        {appsToRender.map((app) => {
          const href = app.adminNavigation?.path || "";
          const id = `nav-app-${app.slug}`;
          const isActive = pathname.endsWith(href);

          return (
            <Link className={`${baseClass}__link`} href={href} id={id} key={app.slug} prefetch={false}>
              {isActive && <div className={`${baseClass}__link-indicator`} />}
              <span className={`${baseClass}__link-label`}>{getTranslation(app.adminNavigation?.label, i18n)}</span>
            </Link>
          );
        })}
      </NavGroup>
    </>
  );
};
