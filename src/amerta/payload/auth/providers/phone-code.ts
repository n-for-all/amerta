import { AuthProvider, AuthResult } from "../types";

// Sign in with a one-time code sent to the customer's phone by WhatsApp (through PubSub or Twilio) or SMS (through
// Twilio Verify), with the store's own keys. Not an OAuth provider: the code is asked for and checked through
// /api/customers/phone-code/send, /verify and /complete.
const usesWhatsApp = (sibling: any) => (sibling?.channel || "whatsapp_sms") !== "sms";
const usesTwilio = (sibling: any) => (sibling?.channel || "whatsapp_sms") !== "whatsapp" || sibling?.whatsappProvider === "twilio";
const usesPubsub = (sibling: any) => usesWhatsApp(sibling) && sibling?.whatsappProvider !== "twilio";
export const PhoneCodeProvider: AuthProvider = {
  slug: "phone-code",
  label: "Phone code",

  settingsFields: [
    {
      name: "channel",
      label: "Send the code by",
      type: "select",
      defaultValue: "whatsapp_sms",
      options: [
        { label: "WhatsApp, with SMS as a backup", value: "whatsapp_sms" },
        { label: "WhatsApp only", value: "whatsapp" },
        { label: "SMS only", value: "sms" },
      ],
    },
    {
      name: "whatsappProvider",
      label: "Send WhatsApp codes through",
      type: "select",
      defaultValue: "pubsub",
      options: [
        { label: "PubSub", value: "pubsub" },
        { label: "Twilio", value: "twilio" },
      ],
      admin: { condition: (_data, sibling) => usesWhatsApp(sibling), description: "PubSub sends the code from your own WhatsApp number, in its authentication template." },
    },
    {
      name: "pubsubApiKey",
      label: "PubSub API key",
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: "In PubSub: Account → API key. Kept secret: it is never shown to visitors or AI tools." },
    },
    {
      name: "pubsubAppKey",
      label: "PubSub app key",
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: "In PubSub: the app that has your WhatsApp number, on its settings page." },
    },
    {
      name: "pubsubPhoneNumberId",
      label: "WhatsApp number ID",
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: "The ID of the WhatsApp number that sends the codes, as PubSub lists it." },
    },
    {
      name: "pubsubTemplate",
      label: "Authentication template name",
      type: "text",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: "The name of the number's approved authentication template (the kind with a Copy code button), as Meta shows it." },
    },
    {
      name: "pubsubLanguage",
      label: "Template language",
      type: "text",
      defaultValue: "en",
      admin: { condition: (_data, sibling) => usesPubsub(sibling), description: "The template's language code, like en or en_US." },
    },
    {
      name: "accountSid",
      label: "Twilio Account SID",
      type: "text",
      admin: { condition: (_data, sibling) => usesTwilio(sibling), description: "In the Twilio Console, on the account's home page. Starts with AC." },
    },
    {
      name: "authToken",
      label: "Twilio Auth Token",
      type: "text",
      admin: { condition: (_data, sibling) => usesTwilio(sibling), description: "Next to the Account SID in the Twilio Console. Kept secret: it is never shown to visitors or AI tools." },
    },
    {
      name: "verifyServiceSid",
      label: "Twilio Verify Service SID",
      type: "text",
      admin: { condition: (_data, sibling) => usesTwilio(sibling), description: "In the Twilio Console: Verify → Services → Create new, then copy its Service SID. Starts with VA." },
    },
    {
      name: "createAccounts",
      label: "Create an account for a new number",
      type: "checkbox",
      defaultValue: true,
      admin: { description: "When a number has no account yet, the customer adds their email once and an account is made. Unticked, only customers who already saved this number can sign in with it." },
    },
  ],

  generateAuthUrl: async (): Promise<AuthResult> => ({ status: "error", message: "Phone codes are sent and checked through their own endpoints." }),
  authenticate: async (): Promise<AuthResult> => ({ status: "error", message: "Phone codes are sent and checked through their own endpoints." }),
};

export default PhoneCodeProvider;
