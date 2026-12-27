import { Field, Validate } from "payload";
import { phoneField } from "./phoneField";
import { addressCountryErrors } from "@/amerta/core/utilities/address-rules";

import { L } from "@/amerta/i18n/admin";
/** ISO-2 of the address's country (cached per request) */
async function countryIso(req: any, country: any): Promise<string | null> {
  if (!country) return null;
  if (typeof country === "object") return country.iso_2 || null;
  const cache: Record<string, string | null> = (req.context.countryIsoCache ||= {});
  if (!(country in cache)) {
    const doc: any = await req.payload.findByID({ collection: "country", id: country, depth: 0, req }).catch(() => null);
    cache[country] = doc?.iso_2 || null;
  }
  return cache[country] ?? null;
}

/** Required/format rules that depend on the country (e.g. US: state + ZIP required, no apartment needed) */
const byCountry =
  (field: "address" | "apartment" | "state" | "postalCode"): Validate =>
  async (value, { siblingData, req }: any) => {
    const iso = await countryIso(req, siblingData?.country);
    const errors = addressCountryErrors({ ...siblingData, [field]: value }, iso);
    return errors[field] || true;
  };

export const addressField: Field = {
  type: "group",
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "title",
          type: "text",
          label: L("fields_addressTitleEGHomeOrWork"),
        },
        {
          name: "type",
          type: "select",
          label: L("label_type"),
          defaultValue: "2",
          options: [
            {
              label: L("label_shippingBilling"),
              value: "2",
            },
            {
              label: L("label_shippingOnly"),
              value: "0",
            },
            {
              label: L("label_billingOnly"),
              value: "1",
            },
          ],
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "firstName",
          label: L("label_firstName"),
          type: "text",
          required: true,
        },
        {
          name: "lastName",
          label: L("label_lastName"),
          type: "text",
          required: true,
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "country",
          label: L("label_country"),
          type: "relationship",
          relationTo: "country",
          required: true,
        },
        {
          name: "city",
          type: "text",
          label: L("label_city"),
          required: true,
        },
      ],
    },
    {
      name: "address",
      type: "textarea",
      label: L("label_addressAreaLandmark"),
      validate: byCountry("address"),
    },
    {
      name: "street",
      type: "text",
      label: L("label_street"),
      required: true,
    },
    {
      type: "row",
      fields: [
        {
          name: "apartment",
          type: "text",
          label: L("label_apartmentVillaNo"),
          validate: byCountry("apartment"),
        },
        {
          name: "building",
          type: "text",
          label: L("label_building"),
        },
        {
          name: "floor",
          type: "text",
          label: L("label_floor"),
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "state",
          type: "text",
          label: L("label_stateProvince"),
          validate: byCountry("state"),
        },
        {
          name: "postalCode",
          type: "text",
          label: L("label_postalCode"),
          validate: byCountry("postalCode"),
        },
      ],
    },
    phoneField,
    {
      type: "row",
      fields: [
        {
          name: "lat",
          type: "number",
          label: L("label_latitude"),
        },
        {
          name: "lng",
          type: "number",
          label: L("label_longitude"),
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "isDefaultShipping",
          type: "checkbox",
          label: L("label_isDefaultShipping"),
          hooks: {
            beforeChange: [
              ({ data }) => {
                const items = data?.address?.items?.map((item) => item.isDefaultShipping);

                if (items && items.filter(Boolean).length > 1) {
                  // Prevent setting another default if one already exists
                  // You might need to implement logic to unset the other default here
                  throw new Error("Another default shipping address already exists, Please make sure there is only one default address");
                }
              },
            ],
          },
        },
        {
          name: "isDefaultBilling",
          type: "checkbox",
          label: L("label_isDefaultBilling"),
          hooks: {
            beforeChange: [
              ({data }) => {
                const items = data?.address?.items?.map((item) => item.isDefaultBilling);

                if (items && items.filter(Boolean).length > 1) {
                  // Prevent setting another default if one already exists
                  // You might need to implement logic to unset the other default here
                  throw new Error("Another default billing address already exists, Please make sure there is only one default address");
                }
              },
            ],
          },
        },
      ],
    },
  ],
};
