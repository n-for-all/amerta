import { colorPickerField } from "@/amerta/fields/color";
import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ManifestFields: Field[] = [
  {
    name: "manifestIcon",
    type: "upload",
    label: L("label_manifestIcon"),
    relationTo: "media",
    admin: {
      description: L("settings_pwaIconImageMustBeExactly"),
    },
    validate: async (value, { req }) => {
      if (!value) return true; // Optional field

      try {
        const media = await req.payload.findByID({
          collection: "media",
          id: value,
        });

        // Check file format
        const allowedMimeTypes = ["image/svg+xml", "image/png", "image/webp"];
        if (!allowedMimeTypes.includes(media.mimeType)) {
          return "Icon must be SVG, PNG, or WebP format only";
        }

        // SVG doesn't have width/height dimensions, so skip size check for SVG
        if (media.mimeType !== "image/svg+xml") {
          if (media.width !== 512 || media.height !== 512) {
            return "Image must be exactly 512x512 pixels";
          }
        }

        return true;
      } catch (error) {
        console.error(error);
        return "Invalid image";
      }
    },
  },
  {
    name: "desktopScreenshot",
    type: "upload",
    label: L("label_desktopScreenshot"),
    relationTo: "media",
    admin: {
      description: L("settings_desktopPwaScreenshotMustBeExactly"),
    },
    validate: async (value, { req }) => {
      if (!value) return true; // Optional field

      try {
        const media = await req.payload.findByID({
          collection: "media",
          id: value,
        });

        if (media.width !== 1920 || media.height !== 1080) {
          return "Desktop screenshot must be exactly 1920x1080 pixels";
        }

        return true;
      } catch (error) {
        console.error(error);
        return "Invalid image";
      }
    },
  },
  {
    name: "mobileScreenshot",
    type: "upload",
    label: L("label_mobileScreenshot"),
    relationTo: "media",
    admin: {
      description: L("settings_mobilePwaScreenshotMustBeExactly"),
    },
    validate: async (value, { req }) => {
      if (!value) return true; // Optional field

      try {
        const media = await req.payload.findByID({
          collection: "media",
          id: value,
        });

        if (media.width !== 1080 || media.height !== 1920) {
          return "Mobile screenshot must be exactly 1080x1920 pixels";
        }

        return true;
      } catch (error) {
        console.error(error);
        return "Invalid image";
      }
    },
  },
  colorPickerField({
    name: "themeColor",
    label: L("label_themeColor"),
    admin: {
      description: L("settings_primaryThemeColorForPwaEG"),
    },
  }),
  colorPickerField({
    name: "backgroundColor",
    label: L("label_backgroundColor"),
    admin: {
      description: L("settings_backgroundColorForPwaEGFfffff"),
    },
  }),
  {
    name: "scope",
    type: "text",
    label: L("label_pwaScope"),
    defaultValue: "/",
    admin: {
      description: L("settings_navigationScopeForThePwaDefault"),
    },
  },
  {
    name: "lang",
    type: "text",
    label: L("label_language"),
    defaultValue: "en",
    admin: {
      description: L("settings_primaryLanguageForThePwaDefault"),
    },
  },
  {
    name: "dir",
    type: "select",
    label: L("label_textDirection"),
    defaultValue: "ltr",
    options: [
      {
        label: L("settings_leftToRightLtr"),
        value: "ltr",
      },
      {
        label: L("settings_rightToLeftRtl"),
        value: "rtl",
      },
    ],
    admin: {
      description: L("settings_textDirectionForThePwa"),
    },
  },
  {
    name: "pwaId",
    type: "text",
    label: L("label_pwaId"),
    admin: {
      description: L("settings_uniqueIdentifierForThePwa"),
    },
  },
];
