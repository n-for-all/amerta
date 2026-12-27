/**
 * @module Collections/Products/Products
 * @title Products
 * @description This module defines the collections related to the products functionality in Amerta, including product details, options, collections, brands, tags, media, and reviews.
 */

import ThemeShopBlocks from "@/amerta/theme/blocks";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { MetaDescriptionField } from "@payloadcms/plugin-seo/dist/fields/MetaDescription";
import { MetaImageField } from "@payloadcms/plugin-seo/dist/fields/MetaImage";
import { MetaTitleField } from "@payloadcms/plugin-seo/dist/fields/MetaTitle";
import { OverviewField } from "@payloadcms/plugin-seo/dist/fields/Overview";
import { PreviewField } from "@payloadcms/plugin-seo/dist/fields/Preview";
import { CollectionConfig } from "payload";
import { revalidateProduct } from "./hooks/revalidateProduct";
import { indexNowAfterChange, indexNowAfterDelete } from "@/amerta/utilities/indexNow";
import { admins } from "@/amerta/access/admins";
import { adminsOrPublished } from "@/amerta/access/adminsOrPublished";
import { slugField } from "@/amerta/fields/slug";

import { L, S, at } from "@/amerta/i18n/admin";
export const Products: CollectionConfig = {
  slug: "products",
  // The admin's quick search also finds a product by its codes
  custom: { search: { fields: ["sku", "barcode", "variants.sku", "variants.barcode", "slug"], order: 1 } },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "_status"],
    preview: (doc, { locale }) => {
      return `${getServerSideURL()}/next/preview?url=${encodeURIComponent(`${getServerSideURL()}/${locale}/product/${doc.slug}`)}&secret=${process.env.PAYLOAD_PUBLIC_DRAFT_SECRET}`;
    },
    components: {
      edit: {
        beforeDocumentControls: ["@/amerta/fields/translate/AIAgentButton#AIAgentButton"],
      },
    },
  },
  hooks: {
    afterChange: [revalidateProduct, indexNowAfterChange("products")],
    afterDelete: [indexNowAfterDelete("products")],
  },
  versions: {
    drafts: true,
  },
  access: {
    // Drafts are for admins only; everyone else sees published products
    read: adminsOrPublished,
    // Their saved versions (drafts included) too: staff who are not admins could read them through /api
    readVersions: admins,
    create: admins,
    update: admins,
    delete: admins,
    admin: admins,
  },
  fields: [
    {
      name: "title",
      label: L("label_title"),
      type: "text",
      required: true,
      localized: true,
    },
    {
      name: "callout",
      label: L("label_callout"),
      type: "text",
      localized: true,
      admin: {
        description: L("products_anOptionalCalloutToDisplayOn"),
      },
    },
    {
      name: "images",
      label: L("label_images"),
      type: "upload",
      relationTo: "product-media",
      hasMany: true,
      localized: true,
    },
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_productDetails"),
          fields: [
            {
              name: "type",
              label: L("label_type"),
              type: "select",
              defaultValue: "simple",
              options: [
                {
                  label: L("label_simple"),
                  value: "simple",
                },
                {
                  label: L("label_variant"),
                  value: "variant",
                },
                {
                  label: L("label_bundle"),
                  value: "bundle",
                },
              ],
            },
            {
              type: "row",
              admin: { condition: (data) => data.type === "bundle" },
              fields: [
                {
                  name: "bundleItemName",
                  label: L("products_thisProductSItem"),
                  type: "text",
                  localized: true,
                  admin: { width: "50%", description: L("products_whatTheBundleItselfIsShown") },
                },
                {
                  name: "bundleItemDetail",
                  label: L("label_itemDetail"),
                  type: "text",
                  localized: true,
                  admin: { width: "50%", description: L("products_optionalSecondLineEG2Players") },
                },
              ],
            },
            {
              name: "bundleItems",
              label: L("label_includedProducts"),
              type: "array",
              minRows: 1,
              labels: { singular: L("label_product"), plural: L("collection_products") },
              validate: (rows: any, { req }: any) => (Array.isArray(rows) && rows.filter((r: any) => r?.isMain).length > 1 ? at("products_onlyOneMainIncluded", null, req) : true),
              admin: {
                condition: (data) => data.type === "bundle",
                description: L("products_productsThatComeWithThisBundle"),
              },
              fields: [
                {
                  type: "row",
                  fields: [
                    {
                      name: "product",
                      label: L("label_product"),
                      type: "relationship",
                      relationTo: "products",
                      required: true,
                      filterOptions: { type: { in: ["simple", "variant"] } },
                      admin: { width: "40%" },
                    },
                    {
                      // Which variant of a variant product (its id); empty for a simple product
                      name: "variant",
                      label: L("label_variant"),
                      type: "text",
                      admin: {
                        width: "30%",
                        components: { Field: "@/amerta/components/Product/ProductVariant" },
                      },
                    },
                    {
                      name: "quantity",
                      label: L("label_quantity"),
                      type: "number",
                      required: true,
                      defaultValue: 1,
                      min: 1,
                      admin: { width: "15%" },
                    },
                    {
                      name: "isMain",
                      label: L("label_mainShownFirst"),
                      type: "checkbox",
                      admin: { width: "15%", style: { alignSelf: "center" } },
                    },
                  ],
                },
              ],
            },
            {
              name: "bundleChoices",
              label: L("label_customerChoices"),
              type: "array",
              labels: { singular: L("label_choice"), plural: L("label_choices") },
              admin: {
                condition: (data) => data.type === "bundle",
                description: L("products_letTheCustomerPickOneProduct"),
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
                      admin: { width: "35%", placeholder: S("label_chooseYourGame") },
                    },
                    {
                      name: "products",
                      label: L("collection_products"),
                      type: "relationship",
                      relationTo: "products",
                      hasMany: true,
                      required: true,
                      filterOptions: { type: { equals: "simple" } },
                      admin: { width: "45%" },
                    },
                    {
                      name: "quantity",
                      label: L("label_quantity"),
                      type: "number",
                      required: true,
                      defaultValue: 1,
                      min: 1,
                      admin: { width: "20%" },
                    },
                  ],
                },
              ],
            },
            {
              name: "excerpt",
              label: L("label_excerpt"),
              type: "textarea",
              localized: true,
              required: false,
            },
            {
              name: "description",
              label: L("cron_jobDescription"),
              type: "richText",
              localized: true,
              required: false,
            },

            {
              name: "variants",
              label: L("label_variants"),
              type: "array",
              admin: {
                condition: (data) => {
                  if (data.type == "variant") {
                    return true;
                  } else {
                    return false;
                  }
                },
              },
              labels: {
                singular: L("label_variant"),
                plural: L("label_variants"),
              },
              fields: [
                {
                  type: "row",
                  fields: [
                    {
                      label: false,
                      name: "variant",
                      type: "json",
                      required: true,
                      admin: {
                        components: {
                          Field: "@/amerta/components/VariantField/",
                        },
                      },
                      jsonSchema: {
                        uri: "a://variant-schema.json",
                        fileMatch: ["*"],
                        schema: {
                          type: "object",
                          description: "Map of Option IDs to selected values",
                          additionalProperties: {
                            type: "object",
                            required: ["name", "value"],
                            properties: {
                              name: { type: "string" },
                              value: { type: "string" },
                            },
                          },
                        },
                      },
                    },
                    {
                      label: L("label_regularPrice"),
                      type: "number",
                      required: true,
                      admin: {
                        components: {
                          Field: "@/amerta/components/Price/",
                        },
                      },
                      name: "price",
                    },
                    {
                      label: L("label_salePrice"),
                      type: "number",
                      name: "salePrice",
                      admin: {
                        components: {
                          Field: "@/amerta/components/Price/",
                        },
                      },
                    },
                  ],
                },
                {
                  type: "row",
                  fields: [
                    {
                      label: L("products_skuStockKeepingUnit"),
                      name: "sku",
                      type: "text",
                    },
                    {
                      label: L("products_barcodeIsbnUpcGtinEtc"),
                      name: "barcode",
                      type: "text",
                    },
                  ],
                },
                {
                  label: L("label_image"),
                  name: "image",
                  type: "upload",
                  relationTo: "product-media",
                  localized: true,
                },
                {
                  label: L("label_trackInventory"),
                  name: "trackInventory",
                  type: "checkbox",
                },
                {
                  type: "row",
                  fields: [
                    {
                      label: L("label_quantity"),
                      name: "quantity",
                      type: "number",
                      required: true,
                      admin: {
                        condition: (data, siblingData) => {
                          if (siblingData.trackInventory) {
                            return true;
                          } else {
                            return false;
                          }
                        },
                      },
                    },
                    {
                      label: L("label_stockStatus"),
                      name: "stockStatus",
                      type: "select",
                      required: true,
                      options: [
                        {
                          label: L("label_inStock"),
                          value: "in_stock",
                        },
                        {
                          label: L("label_outOfStock"),
                          value: "out_of_stock",
                        },
                        {
                          label: L("label_onBackOrder"),
                          value: "on_backorder",
                        },
                      ],
                      admin: {
                        condition: (data, siblingData) => {
                          if (!siblingData.trackInventory) {
                            return true;
                          } else {
                            return false;
                          }
                        },
                      },
                    },
                  ],
                },
                {
                  label: L("products_requiresShippingIfNotCustomersWonT"),
                  name: "requires_shipping",
                  defaultValue: true,
                  type: "checkbox",
                },
                {
                  type: "collapsible",
                  label: L("products_dimensionsHxwxlInCmInchWeightIn"),
                  fields: [
                    {
                      type: "row",
                      fields: [
                        {
                          label: L("label_width"),
                          name: "width",
                          type: "number",
                        },
                        {
                          label: L("label_length"),
                          name: "length",
                          type: "number",
                        },
                      ],
                    },
                    {
                      type: "row",
                      fields: [
                        {
                          label: L("label_height"),
                          name: "height",
                          type: "number",
                        },
                        {
                          label: L("label_weight"),
                          name: "weight",
                          type: "number",
                          localized: true,
                        },
                      ],
                    },
                  ],
                  admin: {
                    initCollapsed: true,
                  },
                },
              ],
            },
            {
              type: "row",
              admin: {
                condition: (data) => {
                  if (data.type == "simple" || data.type == "bundle") {
                    return true;
                  } else {
                    return false;
                  }
                },
              },
              fields: [
                {
                  label: L("label_regularPrice"),
                  type: "number",
                  required: true,
                  admin: {
                    components: {
                      Field: "@/amerta/components/Price/",
                    },
                  },
                  name: "price",
                },
                {
                  label: L("label_salePrice"),
                  type: "number",
                  name: "salePrice",
                  admin: {
                    components: {
                      Field: "@/amerta/components/Price/",
                    },
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  label: L("products_skuStockKeepingUnit"),
                  name: "sku",
                  type: "text",
                },
                {
                  label: L("products_barcodeIsbnUpcGtinEtc"),
                  name: "barcode",
                  type: "text",
                },
              ],
            },
            {
              name: "notSoldSeparately",
              label: L("label_notSoldSeparately"),
              type: "checkbox",
              admin: {
                condition: (data) => data.type !== "bundle",
                description: L("products_onlySoldAsAChoiceInside"),
              },
            },
            {
              name: "trackInventory",
              label: L("label_trackInventory2"),
              type: "checkbox",
              admin: {
                condition: (data) => {
                  if (data.type == "simple" || data.type == "bundle") {
                    return true;
                  } else {
                    return false;
                  }
                },
              },
            },
            {
              label: L("label_stockStatus"),
              name: "stockStatus",
              type: "select",
              defaultValue: "in_stock",
              required: true,
              options: [
                {
                  label: L("label_inStock"),
                  value: "in_stock",
                },
                {
                  label: L("label_outOfStock"),
                  value: "out_of_stock",
                },
                {
                  label: L("label_onBackOrder"),
                  value: "on_backorder",
                },
              ],
              admin: {
                condition: (data) => {
                  if (!data.trackInventory && (data.type == "simple" || data.type == "bundle")) {
                    return true;
                  } else {
                    return false;
                  }
                },
              },
            },
            {
              label: L("label_quantity"),
              name: "quantity",
              type: "number",
              admin: {
                condition: (data) => {
                  if ((data.type == "simple" || data.type == "bundle") && data.trackInventory) {
                    return true;
                  } else {
                    return false;
                  }
                },
              },
            },
            {
              type: "collapsible",
              label: L("products_dimensionsHxwxlInCmInchWeightIn"),
              admin: {
                condition: (data) => {
                  if (data.type == "simple" || data.type == "bundle") {
                    return true;
                  } else {
                    return false;
                  }
                },
                initCollapsed: true,
              },
              fields: [
                {
                  type: "row",
                  fields: [
                    {
                      label: L("label_width"),
                      name: "width",
                      type: "number",
                    },
                    {
                      label: L("label_length"),
                      name: "length",
                      type: "number",
                    },
                  ],
                },
                {
                  type: "row",
                  fields: [
                    {
                      label: L("label_height"),
                      name: "height",
                      type: "number",
                    },
                    {
                      label: L("label_weight"),
                      name: "weight",
                      type: "number",
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: L("nav_content"),
          fields: [
            {
              name: "layout",
              label: L("label_layout"),
              type: "blocks",
              required: false,
              blocks: [...ThemeShopBlocks],
            },
            {
              name: "showProductDetails",
              label: L("label_showProductDetails"),
              type: "checkbox",
              defaultValue: true,
            },
            {
              name: "productDetails",
              label: L("label_productDetails"),
              type: "array",
              admin: {
                condition: (data) => data.showProductDetails === true,
              },
              labels: {
                singular: L("label_detail"),
                plural: L("label_details"),
              },
              fields: [
                {
                  name: "detail",
                  label: L("label_detail"),
                  type: "text",
                  required: true,
                  localized: true,
                },
              ],
            },
            {
              name: "showProductFeatures",
              label: L("label_showProductFeatures"),
              type: "checkbox",
              defaultValue: true,
            },
            {
              name: "productFeatures",
              label: L("label_productFeatures"),
              type: "array",
              admin: {
                condition: (data) => data.showProductFeatures === true,
              },
              labels: {
                singular: L("label_feature"),
                plural: L("label_features"),
              },
              fields: [
                {
                  name: "feature",
                  label: L("label_feature"),
                  type: "text",
                  required: true,
                  localized: true,
                },
              ],
            },
            {
              name: "showBenefits",
              label: L("label_showBenefits"),
              type: "checkbox",
              defaultValue: true,
            },
            {
              name: "benefits",
              label: L("label_benefits"),
              type: "array",
              admin: {
                condition: (data) => data.showBenefits === true,
              },
              labels: {
                singular: L("label_benefit"),
                plural: L("label_benefits"),
              },
              fields: [
                {
                  type: "row",
                  fields: [
                    {
                      name: "icon",
                      label: L("label_icon"),
                      type: "text",
                      required: false,
                      admin: {
                        components: {
                          Field: "@/amerta/fields/icon/IconField",
                        },
                      },
                    },
                    {
                      name: "title",
                      label: L("label_title"),
                      type: "text",
                      required: true,
                      admin: {
                        width: "40%",
                      },
                      localized: true,
                    },
                    {
                      name: "description",
                      label: L("cron_jobDescription"),
                      type: "text",
                      required: true,
                      admin: {
                        width: "40%",
                      },
                      localized: true,
                    },
                  ],
                },
              ],
            },
            {
              name: "showFAQs",
              label: L("label_showFaqs"),
              type: "checkbox",
              defaultValue: true,
            },
            {
              name: "faqs",
              label: L("label_faqs"),
              type: "array",
              admin: {
                condition: (data) => data.showFAQs === true,
              },
              labels: {
                singular: L("label_faq"),
                plural: L("label_faqs"),
              },
              fields: [
                {
                  type: "row",
                  fields: [
                    {
                      name: "question",
                      label: L("label_question"),
                      type: "text",
                      required: true,
                      admin: {
                        width: "50%",
                      },
                      localized: true,
                    },
                    {
                      name: "answer",
                      label: L("label_answer"),
                      type: "textarea",
                      required: true,
                      admin: {
                        width: "50%",
                      },
                      localized: true,
                    },
                  ],
                },
              ],
            },
            {
              name: "showPairWith",
              label: L("products_showPairItWith"),
              type: "checkbox",
              defaultValue: true,
            },
            {
              name: "pairWithProducts",
              label: L("products_pairItWithRelatedProducts"),
              type: "relationship",
              relationTo: "products",
              hasMany: true,
              admin: {
                condition: (data) => data.showPairWith === true,
              },
              filterOptions: ({ id }) => {
                return {
                  id: {
                    not_in: [id],
                  },
                };
              },
            },
            {
              name: "relatedProducts",
              label: L("label_relatedProducts"),
              type: "relationship",
              relationTo: "products",
              hasMany: true,
              filterOptions: ({ id }) => {
                return {
                  id: {
                    not_in: [id],
                  },
                };
              },
            },
          ],
        },
      ],
    },
    {
      type: "group",
      name: "meta",
      label: L("label_seo"),
      localized: true,
      fields: [
        OverviewField({
          titlePath: "meta.title",
          descriptionPath: "meta.description",
          imagePath: "meta.image",
        }),
        MetaTitleField({
          hasGenerateFn: true,
        }),
        MetaImageField({
          relationTo: "product-media",
        }),
        MetaDescriptionField({}),
        PreviewField({
          hasGenerateFn: true,
          titlePath: "meta.title",
          descriptionPath: "meta.description",
        }),
      ],
    },
    {
      name: "publishedOn",
      label: L("label_publishedOn"),
      type: "date",
      admin: {
        position: "sidebar",
        date: {
          pickerAppearance: "dayAndTime",
        },
      },
      hooks: {
        beforeChange: [
          ({ siblingData, value }) => {
            if (siblingData._status === "published" && !value) {
              return new Date();
            }
            return value;
          },
        ],
      },
    },
    {
      name: "collections",
      label: L("mcpKeys_tabCollections"),
      type: "relationship",
      relationTo: "collections",
      hasMany: true,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "isFeatured",
      label: L("label_isFeatured"),
      type: "checkbox",
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "brand",
      label: L("label_brand"),
      type: "relationship",
      relationTo: "product-brands",
      hasMany: false,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "tags",
      label: L("collection_tags"),
      type: "relationship",
      relationTo: "product-tags",
      hasMany: true,
      admin: {
        position: "sidebar",
      },
    },
    ...slugField(),
    {
      name: "stores",
      label: L("label_stores"),
      type: "relationship",
      relationTo: "store",
      hasMany: true,
      defaultValue: async ({ req }) => {
        const defaultStores = await req.payload.find({
          collection: "store",
          where: {
            enabled: { equals: "1" },
          },
        });
        if (!defaultStores || defaultStores.docs.length == 0) {
          return [];
        }
        return defaultStores.docs.map((s) => s.id);
      },
      admin: {
        position: "sidebar",
      },
    },
    {
      label: L("collection_salesChannel"),
      name: "salesChannels",
      type: "relationship",
      relationTo: "sales-channel",
      hasMany: true,
      defaultValue: async ({ req }) => {
        const defaultSalesChannels = await req.payload.find({
          collection: "sales-channel",
          where: {
            enabled: { equals: "1" },
          },
        });
        if (!defaultSalesChannels || defaultSalesChannels.docs.length == 0) {
          return [];
        }
        return defaultSalesChannels.docs.map((s) => s.id);
      },
      admin: {
        position: "sidebar",
        description: L("products_thisProductWillOnlyBeAvailable"),
      },
      required: true,
    },
    {
      label: L("products_onlyAllowInTheseCountries"),
      name: "countries",
      type: "relationship",
      relationTo: "country",
      hasMany: true,
      admin: {
        position: "sidebar",
        description: L("products_ifSetThisProductWillOnly"),
      },
    },

    {
      name: "skipSync",
      label: L("label_skipSync"),
      type: "checkbox",
      admin: {
        position: "sidebar",
        readOnly: true,
        hidden: true,
      },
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
    {
      name: "rating",
      label: L("label_averageRating"),
      type: "number",
      defaultValue: 0,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "reviewCount",
      label: L("label_reviewCount"),
      type: "number",
      defaultValue: 0,
      admin: {
        position: "sidebar",
      },
    },
  ],
};
