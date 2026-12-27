import { colorPickerField } from "@/amerta/fields/color";
import { link } from "@/amerta/fields/link/link";
import type { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopHeroVideoBlock: Block = {
  slug: "themeShopHeroVideo",
  interfaceName: "ThemeShopHeroVideoBlock",
  labels: {
    singular: L("blocks_themeShopHeroVideo"),
    plural: L("blocks_themeShopHeroVideos"),
  },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "alignment",
          label: L("label_textAlignment"),
          type: "select",
          defaultValue: "left",
          options: [
            { label: L("label_left"), value: "left" },
            { label: L("label_center"), value: "center" },
            { label: L("label_right"), value: "right" },
          ],
        },
        {
          name: "direction",
          label: L("label_direction"),
          type: "select",
          defaultValue: "right",
          options: [
            { label: L("label_left"), value: "left" },
            { label: L("label_center"), value: "center" },
            { label: L("label_right"), value: "right" },
          ],
        },
      ],
    },
    {
      name: "spacing",
      label: L("label_buttonSpacing"),
      type: "select",
      defaultValue: "gap-2",
      options: [
        { label: L("label_none"), value: "gap-0" },
        { label: L("label_small"), value: "gap-1" },
        { label: L("label_medium"), value: "gap-2" },
        { label: L("label_large"), value: "gap-3" },
        { label: L("label_xLarge"), value: "gap-4" },
        { label: L("label_xxLarge"), value: "gap-5" },
        { label: L("label_xxxLarge"), value: "gap-6" },
        { label: L("label_4xLarge"), value: "gap-7" },
        { label: L("label_5xLarge"), value: "gap-8" },
        { label: L("label_6xLarge"), value: "gap-9" },
        { label: L("label_7xLarge"), value: "gap-10" },
      ],
    },
    {
      type: "collapsible",
      label: L("label_background"),
      fields: [
        {
          name: "blur",
          label: L("label_backgroundBlurPx"),
          type: "number",
          defaultValue: 25,
          min: 0,
          max: 100,
        },
        {
          type: "row",
          fields: [
            {
              name: "bgVideoType",
              label: L("label_backgroundVideoSource"),
              type: "radio",
              defaultValue: "upload",
              options: [
                { label: L("label_uploadFile"), value: "upload" },
                { label: L("label_externalUrl"), value: "url" },
              ],
            },
          ],
        },
        {
          name: "bgVideo",
          label: L("blocks_backgroundVideoPriorityOverImage"),
          type: "upload",
          relationTo: "media",
          admin: {
            condition: (_, siblingData) => siblingData.bgVideoType === "upload",
          },
        },
        {
          name: "bgVideoUrl",
          label: L("label_backgroundVideoUrl"),
          type: "text",
          admin: {
            condition: (_, siblingData) => siblingData.bgVideoType === "url",
            description: L("blocks_directLinkToMp4FileRecommended"),
          },
        },
        // -----------------------------
        {
          name: "bgImage",
          label: L("label_backgroundImage"),
          type: "upload",
          relationTo: "media",
        },
        {
          name: "bgOverlay",
          label: L("label_backgroundOverlayColor"),
          type: "select",
          defaultValue: "after:bg-black/50",
          options: [
            { label: L("label_transparent"), value: "after:bg-transparent" },
            ...(["black", "white"] as const).flatMap((color) =>
              [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map((percent) => ({
                label: ({ t }: { t: (key: any, values?: any) => string }) => t(color === "black" ? "amerta:blocks_blackPercent" : "amerta:blocks_whitePercent", { percent }),
                value: percent === 100 ? `after:bg-${color}` : `after:bg-${color}/${percent}`,
              })),
            ),
          ],
        },
      ],
    },
    {
      type: "collapsible",
      label: L("label_foreground"),
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "videoType",
              label: L("label_mainVideoSource"),
              type: "radio",
              defaultValue: "upload",
              options: [
                { label: L("label_uploadFile"), value: "upload" },
                { label: L("label_externalUrl"), value: "url" },
              ],
            },
          ],
        },
        {
          name: "video",
          label: L("blocks_videoPriorityOverImage"),
          type: "upload",
          relationTo: "media",
          admin: {
            condition: (_, siblingData) => siblingData.videoType === "upload",
          },
        },
        {
          name: "videoUrl",
          label: L("label_videoUrl"),
          type: "text",
          admin: {
            condition: (_, siblingData) => siblingData.videoType === "url",
          },
        },
        // -----------------------------
        {
          name: "image",
          label: L("label_image"),
          type: "upload",
          relationTo: "media",
        },
      ],
    },
    {
      name: "blocks",
      label: L("label_blocks"),
      type: "blocks",
      blocks: [
        {
          slug: "text",
          labels: { singular: L("label_text"), plural: L("label_texts") },
          fields: [
            { name: "text", label: L("label_text"), type: "text", defaultValue: "Sample Text", localized: true },
            {
              type: "row",
              fields: [
                {
                  name: "fontWeight",
                  label: L("label_fontWeight"),
                  type: "select",
                  defaultValue: "font-normal",
                  options: [
                    { label: "N", value: "font-normal" },
                    { label: "M", value: "font-medium" },
                    { label: "B", value: "font-bold" },
                    { label: "B+", value: "font-extrabold" },
                    { label: "B++", value: "font-black" },
                  ],
                },
                {
                  name: "fontSize",
                  label: L("label_fontSize"),
                  type: "select",
                  defaultValue: "text-base",
                  options: [
                    { label: "XL", value: "text-2xl" },
                    { label: "L", value: "text-xl" },
                    { label: "M", value: "text-lg" },
                    { label: "N", value: "text-base" },
                    { label: "S", value: "text-sm" },
                  ],
                },
              ],
            },
            {
              name: "leading",
              label: L("label_leadingLineHeight"),
              type: "select",
              defaultValue: "leading-normal",
              options: [
                { label: "8", value: "leading-relaxed" },
                { label: "6", value: "leading-normal" },
                { label: "4", value: "leading-snug" },
                { label: "2", value: "leading-tight" },
                { label: "0", value: "leading-none" },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "marginTop",
                  label: L("label_marginTop"),
                  type: "select",
                  defaultValue: "md:mt-1",
                  options: [
                    { label: "0", value: "" },
                    { label: "1", value: "md:mt-1" },
                    { label: "2", value: "mt-1 md:mt-2" },
                    { label: "4", value: "mt-2 md:mt-4" },
                    { label: "6", value: "mt-3 md:mt-6" },
                  ],
                },
                {
                  name: "marginBottom",
                  label: L("label_marginBottom"),
                  type: "select",
                  defaultValue: "md:mb-1",
                  options: [
                    { label: "0", value: "" },
                    { label: "1", value: "md:mb-1" },
                    { label: "2", value: "mb-1 md:mb-2" },
                    { label: "4", value: "mb-2 md:mb-4" },
                    { label: "6", value: "mb-3 md:mb-6" },
                  ],
                },
              ],
            },
          ],
        },
        {
          slug: "heading",
          labels: { singular: L("label_heading"), plural: L("label_headings") },
          fields: [
            { name: "text", label: L("label_title"), type: "text", defaultValue: "Sample Title", localized: true },
            {
              name: "type",
              label: L("label_type"),
              type: "select",
              defaultValue: "h1",
              options: ["h1", "h2", "h3", "h4", "h5", "h6"].map((t) => ({ label: t.toUpperCase(), value: t })),
            },
            {
              type: "row",
              fields: [
                colorPickerField({
                  name: "textColor",
                  label: L("label_textColor"),
                  defaultValue: "#ffffff",
                  admin: {
                    description: L("blocks_chooseAColorForThisText"),
                  },
                }),
                { name: "strokeText", label: L("label_strokeText"), type: "checkbox", defaultValue: true },
                colorPickerField({
                  name: "strokeColor",
                  label: L("label_strokeColor"),
                  defaultValue: "#ffffff",
                  admin: {
                    description: L("blocks_chooseAColorForThisStroke"),
                  },
                }),
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "fontWeight",
                  label: L("label_fontWeight"),
                  type: "select",
                  defaultValue: "font-medium",
                  options: [
                    { label: "N", value: "font-normal" },
                    { label: "M", value: "font-medium" },
                    { label: "B", value: "font-bold" },
                    { label: "B+", value: "font-extrabold" },
                    { label: "B++", value: "font-black" },
                  ],
                },
                {
                  name: "fontSize",
                  label: L("label_fontSize"),
                  type: "select",
                  defaultValue: "text-3xl sm:text-4xl md:text-5xl lg:text-6xl",
                  options: [
                    { label: "XXL", value: "text-3xl sm:text-4xl md:text-5xl lg:text-6xl" },
                    { label: "XL", value: "text-2xl sm:text-3xl md:text-4xl lg:text-5xl" },
                    { label: "L", value: "text-xl sm:text-2xl md:text-3xl lg:text-4xl" },
                    { label: "M", value: "text-lg sm:text-xl md:text-2xl lg:text-3xl" },
                    { label: "N", value: "text-base sm:text-lg md:text-xl lg:text-2xl" },
                  ],
                },
              ],
            },
            {
              name: "leading",
              label: L("label_leadingLineHeight"),
              type: "select",
              defaultValue: "leading-normal",
              options: [
                { label: "8", value: "leading-relaxed" },
                { label: "6", value: "leading-normal" },
                { label: "4", value: "leading-snug" },
                { label: "2", value: "leading-tight" },
                { label: "0", value: "leading-none" },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "marginTop",
                  label: L("label_marginTop"),
                  type: "select",
                  defaultValue: "md:mt-1",
                  options: [
                    { label: "0", value: "" },
                    { label: "1", value: "md:mt-1" },
                    { label: "2", value: "mt-1 md:mt-2" },
                    { label: "4", value: "mt-2 md:mt-4" },
                    { label: "6", value: "mt-3 md:mt-6" },
                  ],
                },
                {
                  name: "marginBottom",
                  label: L("label_marginBottom"),
                  type: "select",
                  defaultValue: "md:mb-1",
                  options: [
                    { label: "0", value: "" },
                    { label: "1", value: "md:mb-1" },
                    { label: "2", value: "mb-1 md:mb-2" },
                    { label: "4", value: "mb-2 md:mb-4" },
                    { label: "6", value: "mb-3 md:mb-6" },
                  ],
                },
              ],
            },
          ],
        },
        {
          slug: "buttons",
          labels: { singular: L("label_button"), plural: L("label_buttons") },
          fields: [
            {
              ...link({
                appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
                required: false,
                overrides: {
                  name: "link",
                  label: L("label_link"),
                },
              }),
            },
            {
              name: "casing",
              label: L("label_case"),
              type: "select",
              defaultValue: "",
              options: [
                { label: L("label_default"), value: "" },
                { label: L("label_uppercase"), value: "uppercase" },
                { label: L("label_lowercase"), value: "lowercase" },
                { label: L("label_capitalize"), value: "capitalize" },
              ],
            }
          ],
        },
      ],
    },
  ],
};
