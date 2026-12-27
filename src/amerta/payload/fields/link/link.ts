import deepmerge from "deepmerge";
import type { CollapsibleField, Field, GroupField } from "payload";

import { L } from "@/amerta/i18n/admin";
export type LinkAppearances = "default" | "outline" | "destructive" | "ghost" | "link" | "secondary";

export const appearanceOptions: Record<LinkAppearances, { label: string; value: string }> = {
  default: {
    label: L("label_default"),
    value: "default",
  },
  outline: {
    label: L("label_outline"),
    value: "outline",
  },
  destructive: {
    label: L("label_destructive"),
    value: "destructive",
  },
  ghost: {
    label: L("label_ghost"),
    value: "ghost",
  },
  link: {
    label: L("label_link"),
    value: "link",
  },
  secondary: {
    label: L("label_secondary"),
    value: "secondary",
  },
};

type LinkType = (options?: { appearances?: LinkAppearances[] | false; required?: boolean; disableLabel?: boolean; overrides?: Partial<GroupField> }) => Field;

export const link: LinkType = ({ appearances, disableLabel = false, required = true, overrides = {} } = {}) => {
  const linkCollapsableResult: CollapsibleField = {
    type: "collapsible",
    label: L("label_linkOptions"),
    admin: {
      initCollapsed: true,
      components: {
        Label: "@/amerta/fields/link/RowLabel#Label",
      },
    },
    fields: [],
  };
  const linkResult: GroupField = {
    name: "link",
    label: L("label_link"),
    type: "group",
    admin: {
      hideGutter: true,
    },
    fields: [
      {
        type: "row",
        fields: [
          {
            name: "type",
            label: L("label_type"),
            type: "radio",
            admin: {
              layout: "horizontal",
              width: appearances !== false ? "25%" : "50%",
            },
            defaultValue: "reference",
            options: [
              {
                label: L("label_internalLink"),
                value: "reference",
              },
              {
                label: L("label_customUrl"),
                value: "custom",
              },
            ],
          },
        ],
      },
    ],
  };

  const linkTypes: Field[] = [
    {
      name: "reference",
      type: "relationship",
      admin: {
        condition: (_, siblingData) => siblingData?.type === "reference",
      },
      label: L("fields_documentToLinkTo"),
      relationTo: ["pages", "posts", "categories", "products", "collections", "product-brands"],
      required: required,
    },
    {
      name: "url",
      type: "text",
      admin: {
        condition: (_, siblingData) => siblingData?.type === "custom",
        description: L("fields_useLocaleToInsertTheCurrent"),
      },
      label: L("label_customUrl"),
      required: required,
    },
    {
      name: "newTab",
      type: "checkbox",
      admin: {
        style: {
          alignSelf: "flex-end",
        },
        width: "25%",
      },
      label: L("fields_openInNewTab"),
    },
  ];

  if (!disableLabel) {
    linkTypes.map((linkType) => ({
      ...linkType,
      admin: {
        ...linkType.admin,
        width: "50%",
      },
    }));

    linkResult.fields.push({
      type: "row",
      fields: [
        ...linkTypes,
        {
          name: "label",
          type: "text",
          admin: {
            width: "50%",
            components: {
               Field: "@/amerta/fields/link/AutoLabel#AutoLabel", 
            }
          },
          label: L("label_label"),
          localized: true,
          required: required,
        },
      ],
    });
  } else {
    linkResult.fields = [...linkResult.fields, ...linkTypes];
  }

  if (appearances !== false) {
    let appearanceOptionsToUse = [appearanceOptions.default, appearanceOptions.outline, appearanceOptions.secondary, appearanceOptions.destructive, appearanceOptions.ghost, appearanceOptions.link];

    if (appearances) {
      appearanceOptionsToUse = appearances.map((appearance) => appearanceOptions[appearance]);
    }

    const row: Field[] = [
      {
        name: "size",
        label: L("label_size"),
        type: "select",
        admin: {
          description: L("fields_chooseHowTheLinkSize"),
        },
        defaultValue: "default",
        options: [
          { label: L("label_xSmall"), value: "xs" },
          { label: L("label_small"), value: "sm" },
          { label: L("label_default"), value: "default" },
          { label: L("label_large"), value: "lg" },
        ],
      },
    ];
    row.push({
      name: "appearance",
      label: L("label_appearance"),
      type: "select",
      admin: {
        description: L("fields_chooseHowTheLinkShouldBe"),
      },
      defaultValue: "default",
      options: appearanceOptionsToUse,
    });

    (linkResult.fields[0]! as any).fields?.push(...row);
  }
  linkCollapsableResult.fields.push(deepmerge(linkResult, overrides));

  return linkCollapsableResult;
};
