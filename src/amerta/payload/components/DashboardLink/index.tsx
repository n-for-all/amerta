import type { BasePayload } from "payload";
import type { I18nClient } from "@payloadcms/translations";
import React from "react";

const DashboardLink: React.FC<{ payload: BasePayload; viewType: string; i18n?: I18nClient }> = ({ payload, viewType, i18n }) => {
  return (
    <div className="nav-group">
      <a className={"mb-4 nav__link" + (viewType == "dashboard" ? " active" : "")} id="nav-dashboard" href={payload.config.routes.admin}>
        {viewType == "dashboard" ? <div className="nav__link-indicator"></div> : null}
        <span className="nav__link-label">{i18n ? i18n.t("general:dashboard") : "Dashboard"}</span>
      </a>
    </div>
  );
};

export default DashboardLink;
