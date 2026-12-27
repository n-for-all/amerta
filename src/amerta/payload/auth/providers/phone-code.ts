import { AuthProvider, AuthResult } from "../types";

import { L } from "@/amerta/i18n/admin";
// Sign in with a one-time code sent to the customer's phone by WhatsApp (through PubSub) or SMS (through Twilio
// Verify), with the store's own keys. Not an OAuth provider: the code is asked for and checked through
// /api/customers/phone-code/send, /verify and /complete.
const usesPubsub = (sibling: any) => (sibling?.channel || "whatsapp_sms") !== "sms"; // WhatsApp
const usesTwilio = (sibling: any) => (sibling?.channel || "whatsapp_sms") !== "whatsapp"; // SMS
export const PhoneCodeProvider: AuthProvider = {
  slug: "phone-code",
  label: "Phone code",
  labelKey: "label_phoneCode",

  settingsFields: [
    {
      name: "channel",
      label: L("auth_sendTheCodeBy"),
      type: "select",
      defaultValue: "whatsapp_sms",
      options: [
        { label: L("auth_whatsappWithSmsAsABackup"), value: "whatsapp_sms" },
        { label: L("label_whatsappOnly"), value: "whatsapp" },
        { label: L("label_smsOnly"), value: "sms" },
      ],
    },
    {
      name: "pubsubApiKey",
      label: L("label_pubsubApiKey"),
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: L("auth_whatsappCodesAreSentThroughPubsub") },
    },
    {
      name: "pubsubAppKey",
      label: L("label_pubsubAppKey"),
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: L("auth_inPubsubTheAppThatHas") },
    },
    {
      name: "pubsubPhoneNumberId",
      label: L("label_whatsappNumberId"),
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: L("auth_theIdOfTheWhatsappNumber") },
    },
    {
      name: "pubsubTemplate",
      label: L("label_authenticationTemplateName"),
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: L("auth_theNameOfTheNumberSApproved") },
    },
    {
      name: "pubsubLanguage",
      label: L("label_templateLanguage"),
      type: "text",
      defaultValue: "en",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: L("auth_theTemplateSLanguageCodeLikeEn") },
    },
    {
      name: "accountSid",
      label: L("label_twilioAccountSid"),
      type: "text",
      admin: { condition: (_data, sibling) => usesTwilio(sibling), description: L("auth_smsCodesAreSentThroughTwilio") },
    },
    {
      name: "authToken",
      label: L("label_twilioAuthToken"),
      type: "text",
      admin: { condition: (_data, sibling) => usesTwilio(sibling), description: L("auth_nextToTheAccountSidIn") },
    },
    {
      name: "verifyServiceSid",
      label: L("auth_twilioVerifyServiceSid"),
      type: "text",
      admin: { condition: (_data, sibling) => usesTwilio(sibling), description: L("auth_inTheTwilioConsoleVerify") },
    },
    {
      name: "createAccounts",
      label: L("auth_createAnAccountForANew2"),
      type: "checkbox",
      defaultValue: true,
      admin: { description: L("auth_whenANumberHasNoAccount") },
    },
  ],

  generateAuthUrl: async (): Promise<AuthResult> => ({ status: "error", message: "Phone codes are sent and checked through their own endpoints." }),
  authenticate: async (): Promise<AuthResult> => ({ status: "error", message: "Phone codes are sent and checked through their own endpoints." }),
};

export default PhoneCodeProvider;
