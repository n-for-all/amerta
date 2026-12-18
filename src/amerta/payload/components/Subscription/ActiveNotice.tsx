"use client";

import React, { useEffect, useState } from "react";
import { useConfig, useFormFields } from "@payloadcms/ui";

/** Under "Existing subscriptions while subscriptions are off": how many subscriptions the choice affects */
export const ActiveSubscriptionsNotice: React.FC = () => {
  const { config } = useConfig();
  const whenOff = useFormFields(([fields]) => fields["subscriptions.whenOff"]?.value as string | undefined);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    const query = "where[status][in][0]=active&where[status][in][1]=waiting_payment&where[status][in][2]=waiting_authentication&limit=0&depth=0";
    fetch(`${config.serverURL || ""}${config.routes.api}/subscriptions?${query}`, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => setCount(typeof data?.totalDocs === "number" ? data.totalDocs : null))
      .catch(() => setCount(null));
  }, [config.serverURL, config.routes.api]);

  if (!count) return null;
  const many = count === 1 ? "1 subscription is" : `${count} subscriptions are`;
  return (
    <div style={{ margin: "0 0 var(--base)", padding: "calc(var(--base) * 0.6) var(--base)", borderRadius: "4px", border: "1px solid var(--theme-warning-200)", background: "var(--theme-warning-100)", color: "var(--theme-warning-800)" }}>
      {whenOff === "pause" ? `${many} running. Saving with "Pause them all" pauses ${count === 1 ? "it" : "all of them"}; customers can't resume until subscriptions are on again.` : `${many} running and will keep renewing while new subscriptions can't be started.`}
    </div>
  );
};
