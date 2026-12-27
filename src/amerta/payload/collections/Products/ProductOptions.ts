/**
 * @module Collections/Products/ProductOptions
 * @title Product Options
 * @description This module defines the collections related to the product options functionality in Amerta, including option details, types, and associated metadata.
 */

import { CollectionConfig } from "payload";
import { productOptionDelete } from "./hooks/productOptionDelete";

import { L } from "@/amerta/i18n/admin";
export const ProductOptions: CollectionConfig = {
  slug: "product-options",
  trash: true,
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "type", "showInFilter", "showInSearch", "createdAt"],
    group: "Products",
    // hidden: true,
  },
  access: {
    read: () => true,
  },
  hooks: {
    afterDelete: [productOptionDelete],
  },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "label",
          label: L("mcpKeys_label"),
          type: "text",
          required: true,
          localized: true,
        },
        {
          name: "name",
          label: L("cron_name"),
          type: "text",
          required: true,
        },
        {
          name: "type",
          label: L("label_type"),
          type: "select",
          required: true,
          options: [
            {
              label: L("label_text"),
              value: "text",
            },
            {
              label: L("label_image"),
              value: "image",
            },
            {
              label: L("label_dropdown"),
              value: "dropdown",
            },
            {
              label: L("label_radio"),
              value: "radio",
            },
            {
              label: L("label_color"),
              value: "color",
            },
          ],
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "showInFilter",
          label: L("label_showInFilter"),
          defaultValue: true,
          type: "checkbox",
          admin: {
            width: "25%",
            style: {
              alignSelf: "end",
            },
          },
        },
        {
          name: "showInSearch",
          label: L("label_showInSearch"),
          defaultValue: true,
          type: "checkbox",
          admin: {
            width: "25%",
            style: {
              alignSelf: "end",
            },
          },
        },
      ],
    },
    {
      name: "images",
      label: L("label_images"),
      type: "array",
      admin: {
        condition: (data) => {
          if (data.type == "image") {
            return true;
          } else {
            return false;
          }
        },
      },
      labels: {
        singular: L("label_image"),
        plural: L("label_images"),
      },
      fields: [
        {
          name: "label",
          label: L("mcpKeys_label"),
          type: "text",
          required: true,
          localized: true,
        },
        {
          name: "image",
          label: L("label_image"),
          type: "upload",
          relationTo: "product-media",
          required: true,
        },
      ],
    },
    {
      name: "colors",
      label: L("label_colors"),
      type: "array",
      admin: {
        condition: (data) => {
          if (data.type == "color") {
            return true;
          } else {
            return false;
          }
        },
      },
      labels: {
        singular: L("label_color"),
        plural: L("label_colors"),
      },
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "label",
              label: L("mcpKeys_label"),
              type: "text",
              required: true,
              localized: true,
            },
            {
              name: "color",
              label: L("label_color"),
              type: "text",
              required: true,
              admin: {
                components: {
                  Field: "@/amerta/components/ColorPicker/",
                },
              },
            },
          ],
        },
      ],
    },
    {
      name: "options",
      label: L("label_options"),
      type: "array",
      admin: {
        condition: (data) => {
          if (data.type == "dropdown" || data.type == "radio") {
            return true;
          } else {
            return false;
          }
        },
      },
      labels: {
        singular: L("label_option"),
        plural: L("label_options"),
      },
      fields: [
        {
          name: "option",
          label: L("label_option"),
          type: "text",
          required: true,
        },
        {
          name: "label",
          label: L("mcpKeys_label"),
          type: "text",
          required: false,
          localized: true,
        },
      ],
    },
    {
      name: "createdAt",
      label: L("label_createdAt"),
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
      },
      hooks: {
        beforeChange: [
          ({ value }) => {
            if (!value) {
              return new Date();
            }
            return value;
          },
        ],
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
      hooks: {
        beforeChange: [
          () => {
            return new Date();
          },
        ],
      },
    },
  ],
};
