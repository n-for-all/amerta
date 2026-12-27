import type { Field, TextField } from "payload";
import { L } from "@/amerta/i18n/admin";

export const colorPickerField = (
  options?: {
    colors?: string[];
  } & Partial<TextField>,
): Field => {
  const { colors, ...rest } = options || {};

  return {
    ...rest,
    name: rest?.name || "colorPicker",
    type: "text",
    admin: {
      ...rest?.admin,
      components: {
        ...rest?.admin?.components,
        Field: {
          clientProps: {
            colors,
            defaultValue: rest?.defaultValue,
          },
          path: "@/amerta/fields/color/ColorField#ColorPickerFieldComponent",
        },
      },
    },
    label: rest?.label || L("label_colorPicker"),
  } as TextField;
};
