/**
 * @module Collections/Blog/Posts
 * @title Blog Posts Collection
 * @description This module defines the collections related to the blog posts functionality in Amerta, including posts, categories, and tags. Each collection is structured to support a robust blogging system with features like categorization and tagging for better content organization and discoverability.
 */

import type { CollectionConfig } from "payload";

import { BlocksFeature, FixedToolbarFeature, HeadingFeature, HorizontalRuleFeature, InlineToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import { populateAuthors } from "./hooks/populateAuthors";
import { revalidateDelete, revalidatePost } from "./hooks/revalidatePost";
import { indexNowAfterChange, indexNowAfterDelete } from "@/amerta/utilities/indexNow";

import { MetaDescriptionField, MetaImageField, MetaTitleField, OverviewField, PreviewField } from "@payloadcms/plugin-seo/fields";
import { slugField } from "@/amerta/fields/slug";

import { adminsOrPublished } from "@/amerta/access/adminsOrPublished";
import { admins } from "@/amerta/access/admins";
import { ThemeShopMediaBlock } from "@/amerta/theme/blocks/general/MediaBlock/config";
import { ThemeShopBannerBlock } from "@/amerta/theme/blocks/general/Banner/config";
import { ThemeShopCodeBlock } from "@/amerta/theme/blocks/general/Code/config";
import { getServerSideURL, getURL } from "@/amerta/utilities/getURL";

import { L } from "@/amerta/i18n/admin";
export const Posts: CollectionConfig<"posts"> = {
  slug: "posts",
  trash: true,
  access: {
    create: admins,
    delete: admins,
    read: adminsOrPublished,
    // Their saved versions (drafts included) too: staff who are not admins could read them through /api
    readVersions: admins,
    update: admins,
  },
  defaultPopulate: {
    title: true,
    slug: true,
    categories: true,
    meta: {
      image: true,
      description: true,
    },
  },
  admin: {
    group: "Blog",
    defaultColumns: ["title", "slug", "updatedAt"],
    livePreview: {
      url: ({ data, locale }) => {
        return getURL(`/blog/article/${typeof data?.slug === "string" ? data.slug : ""}`, locale.code);
      },
    },
    preview: (doc, { locale }) => {
      return `${getServerSideURL()}/next/preview?url=${encodeURIComponent(`${getURL(`/blog/article/${doc.slug}`, locale)}`)}&secret=${process.env.PAYLOAD_PUBLIC_DRAFT_SECRET}`;
    },
    useAsTitle: "title",
    components: {
      edit: {
        beforeDocumentControls: ["@/amerta/fields/translate/AIAgentButton#AIAgentButton"],
      },
    },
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
      name: "excerpt",
      label: L("label_excerpt"),
      type: "textarea",
      required: false,
      localized: true,
      admin: {
        description: L("blog_aShortSummaryOrExcerptOf"),
        rows: 5,
      },
    },
    {
      name: "featured",
      type: "checkbox",
      label: L("label_featuredPost"),
      required: false,
      defaultValue: false,
      admin: {
        description: L("blog_markThisPostAsFeaturedTo"),
      },
    },
    {
      type: "tabs",
      tabs: [
        {
          fields: [
            {
              name: "heroImage",
              label: L("label_heroImage"),
              type: "upload",
              relationTo: "media",
            },
            {
              name: "relatedPosts",
              label: L("label_relatedPosts"),
              type: "relationship",
              admin: {
                position: "sidebar",
              },
              filterOptions: ({ id }) => {
                return {
                  id: {
                    not_in: [id],
                  },
                };
              },
              hasMany: true,
              relationTo: "posts",
            },
            {
              name: "content",
              localized: true,
              type: "richText",
              editor: lexicalEditor({
                features: ({ rootFeatures }) => {
                  return [...rootFeatures, HeadingFeature({ enabledHeadingSizes: ["h1", "h2", "h3", "h4"] }), BlocksFeature({ blocks: [ThemeShopBannerBlock, ThemeShopCodeBlock, ThemeShopMediaBlock] }), FixedToolbarFeature(), InlineToolbarFeature(), HorizontalRuleFeature()];
                },
              }),
              label: false,
              required: true,
            },
          ],
          label: L("nav_content"),
        },
        {
          name: "meta",
          localized: true,
          label: L("label_seo"),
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
              relationTo: "media",
            }),

            MetaDescriptionField({}),
            PreviewField({
              // if the `generateUrl` function is configured
              hasGenerateFn: true,

              // field paths to match the target field for data
              titlePath: "meta.title",
              descriptionPath: "meta.description",
            }),
          ],
        },
      ],
    },
    {
      name: "publishedAt",
      label: L("label_publishedAt"),
      type: "date",
      admin: {
        date: {
          pickerAppearance: "dayAndTime",
        },
        position: "sidebar",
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
      name: "authors",
      label: L("label_authors"),
      type: "relationship",
      admin: {
        position: "sidebar",
      },
      hasMany: true,
      relationTo: "users",
    },
    {
      name: "categories",
      label: L("collection_categories"),
      type: "relationship",
      admin: {
        position: "sidebar",
      },
      hasMany: true,
      relationTo: "categories",
    },
    {
      name: "tags",
      label: L("collection_tags"),
      type: "relationship",
      admin: {
        position: "sidebar",
      },
      hasMany: true,
      relationTo: "tags",
    },
    // This field is only used to populate the user data via the `populateAuthors` hook
    // This is because the `user` collection has access control locked to protect user privacy
    {
      name: "populatedAuthors",
      label: L("label_populatedAuthors"),
      type: "array",
      access: {
        update: () => false,
      },
      admin: {
        disabled: true,
        readOnly: true,
      },
      fields: [
        {
          name: "id",
          label: L("label_id"),
          type: "text",
        },
        {
          name: "name",
          label: L("cron_name"),
          type: "text",
        },
      ],
    },
    ...slugField(),
  ],
  hooks: {
    afterChange: [revalidatePost, indexNowAfterChange("posts")],
    afterRead: [populateAuthors],
    afterDelete: [revalidateDelete, indexNowAfterDelete("posts")],
  },
  versions: {
    drafts: {
      autosave: {
        interval: 500, // We set this interval for optimal live preview
      },
      schedulePublish: true,
      localizeStatus: true,
    },
    maxPerDoc: 5,
  },
};
