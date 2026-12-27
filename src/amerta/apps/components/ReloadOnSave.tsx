"use client";

import { useEffect, useRef } from "react";
import { useDocumentInfo, useFormFields } from "@payloadcms/ui";

/**
 * After a save that turned an app on or off, reloads the page so the sidebar's Apps group shows the new set.
 * Saves that leave the active apps as they were don't reload.
 */
export const ReloadOnSave: React.FC = () => {
  const { lastUpdateTime } = useDocumentInfo();
  const activeApps = useFormFields(([fields]) => fields?.activeApps?.value);
  const initialTime = useRef(lastUpdateTime);
  const savedApps = useRef<string | null>(null);
  const current = JSON.stringify(activeApps ?? []);
  if (savedApps.current === null) savedApps.current = current;

  useEffect(() => {
    if (lastUpdateTime > initialTime.current) {
      initialTime.current = lastUpdateTime;
      if (savedApps.current !== current) {
        window.location.reload();
        return;
      }
      savedApps.current = current;
    }
  }, [lastUpdateTime]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
};
