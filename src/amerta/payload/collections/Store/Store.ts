/**
 * @module Collections/Store
 * @title Store Collection
 * @description This module defines the Store collection, including its fields, access control, and hooks.
 */

import { admins } from "@/amerta/access/admins";
import { CollectionConfig } from "payload";

import { L } from "@/amerta/i18n/admin";
export const Store: CollectionConfig = {
  slug: "store",
  labels: {
    plural: "Store",
    singular: "Store",
  },
  admin: {
    group: "Ecommerce",
    useAsTitle: "name",
    defaultColumns: ["name", "enabled", "defaultSalesChannelId", "currencies", "updatedAt"],
  },
  access: {
    read: () => true,
    update: admins,
    create: admins,
    delete: admins,
  },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "name",
          label: L("cron_name"),
          type: "text",
          required: true,
        },
        {
          name: "enabled",
          label: L("label_enabled"),
          type: "select",
          required: true,
          options: [
            {
              label: L("label_enabled"),
              value: "1",
            },
            {
              label: L("label_disabled"),
              value: "0",
            },
          ],
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          label: L("label_defaultSalesChannel"),
          name: "defaultSalesChannelId",
          type: "relationship",
          relationTo: "sales-channel",
          required: true,
        },
        {
          label: L("label_defaultLocation"),
          name: "defaultLocationId",
          type: "relationship",
          relationTo: "country",
        },
      ],
    },
    
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
    },
    {
      name: "metadata",
      label: L("label_metadata"),
      type: "json",
    },
    {
      name: "createdAt",
      label: L("label_createdAt"),
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
      },
    },
    {
      name: "updatedAt",
      label: L("label_updatedAt"),
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
      },
    },
  ],
};
