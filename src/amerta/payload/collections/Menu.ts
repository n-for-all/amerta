/**
 * @module Collections/Menu
 * @title Menu Collection
 * @description This module defines the collections related to the menu functionality in Amerta, including menu details, navigation items, and related handlers.
 */

import type { CollectionConfig } from "payload";

import { link } from "../fields/link/link";
import { slugField } from "@/amerta/fields/slug";
import { Menu as MenuType } from "@/payload-types";
import { revalidateCacheTags } from "@/amerta/utilities/revalidate";

import { L } from "@/amerta/i18n/admin";
const populateNavItems = async ({ doc, req }: { doc: MenuType; req?: any }) => {
  if (doc.navItems && doc.navItems.length > 0) {
    const populatedNavItems = await Promise.all(
      doc.navItems.map(async (navItem) => {
        if (navItem.link) {
          const relationTo = navItem.link?.reference?.relationTo;
          const value = navItem.link?.reference?.value;

          if (relationTo && value) {
            try {
              const populatedDoc = await req.payload.findByID({
                collection: relationTo,
                id: value,
              });

              if (!populatedDoc) return null;

              return {
                ...navItem,
                link: {
                  ...navItem.link,
                  reference: {
                    relationTo: navItem.link.reference?.relationTo,
                    value: populatedDoc,
                  },
                },
              };
            } catch (error) {
              console.error(`Error populating ${relationTo} with ID ${value}:`, error);
              return null;
            }
          }

          return navItem;
        }
        return null;
      }),
    );
    doc.navItems = populatedNavItems.filter((v) => v !== null) as any;
  }
  return doc;
};

export const Menu: CollectionConfig = {
  slug: "menu",
  labels: {
    plural: "Menu",
    singular: "Menu",
  },
  admin: {
    group: "Content",
    useAsTitle: "title",
  },
  access: {
    read: () => true,
  },
  hooks: {
    afterRead: [populateNavItems],
    afterChange: [
      ({ req }) => {
        revalidateCacheTags(["globals"], req);
      },
    ],
  },
  fields: [
    {
      name: "title",
      label: L("label_title"),
      type: "text",
    },
    ...slugField(),
    {
      label: L("label_lastPublishedOn"),
      name: "publishedOn",
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
        date: {
          pickerAppearance: "dayAndTime",
        },
      },
      hooks: {
        beforeChange: [
          () => {
            return new Date();
          },
        ],
      },
    },
    {
      name: "navItems",
      type: "array",
      label: L("label_navigationItems"),
      localized: true,
      maxRows: 6,
      admin: {
        description: L("menu_useLocaleInCustomUrlsTo"),
        components: {
          RowLabel: "@/amerta/fields/link/RowLabel#RowLabel",
        },
      },
      fields: [
        link({
          appearances: false,
        }),
      ],
    },
  ],
};
