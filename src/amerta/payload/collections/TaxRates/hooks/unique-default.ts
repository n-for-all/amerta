/**
 * @module Collections/TaxRates/Hooks
 * @title Unique Default Tax Rate Hook
 * @description This hook ensures that only one default tax rate exists at any given time.
 */

import type { CollectionBeforeChangeHook } from "payload";
import { at } from "@/amerta/i18n/admin";

export const uniqueDefault: CollectionBeforeChangeHook = async ({ data, req, operation, originalDoc }) => {
  if (data.taxType === "default") {
    const { payload } = req;

    // Find existing default tax rate
    const existingDefault = await payload.find({
      collection: "tax-rate",
      where: {
        taxType: {
          equals: "default",
        },
      },
      limit: 1,
    });

    // If we found a default tax rate and it's not the current document, throw error
    if (existingDefault.docs.length > 0) {
      const existingDoc = existingDefault.docs[0]!;
      // Allow update of the same document
      if (operation === "create" || (operation === "update" && existingDoc.id !== originalDoc?.id)) {
        throw new Error(at("taxRates_defaultExists", null, req));
      }
    }
  }

  return data;
};
