import { admins } from "@/amerta/access/admins";
import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const NotificationsFields: Field[] = [
  {
    type: "collapsible",
    label: L("label_productsReviewsNotifications"),
    fields: [
      {
        name: "reviewNotificationsEnabled",
        type: "checkbox",
        label: L("label_enableReviewNotifications"),
        defaultValue: true,
        admin: {
          description: L("settings_enableEmailNotificationsWhenProductReviews"),
        },
      },
      {
        name: "reviewNotificationEmails",
        type: "array",
        // The staff addresses: administrators only, for reading too (the settings are public to read)
        access: { read: admins },
        label: L("settings_reviewNotificationEmailAddresses"),
        admin: {
          condition: (data) => data.reviewNotificationsEnabled,
          description: L("settings_addEmailAddressesThatShouldReceive"),
        },
        fields: [
          {
            name: "email",
            type: "email",
            label: L("label_emailAddress"),
            required: true,
          },
        ],
      },
      {
        name: "reviewNotificationTemplate",
        type: "richText",
        label: L("settings_reviewNotificationEmailTemplate"),
        defaultValue: {
          root: {
            type: "root",
            children: [
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "New Product Review Submitted",
                    bold: true,
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "Product: {productName}",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "Rating: {reviewRating} out of 5 stars",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "Author: {reviewAuthor}",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "Review:",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "{reviewContent}",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "",
                  },
                ],
              },
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    text: "Submitted on: {timestamp}",
                    italic: true,
                  },
                ],
              },
            ],
          },
        },
        admin: {
          condition: (data) => data.reviewNotificationsEnabled,
          description: L("settings_templateForReviewNotificationEmailsUse"),
        },
      },
    ],
  },
];
