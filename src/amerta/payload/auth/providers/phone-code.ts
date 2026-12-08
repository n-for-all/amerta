import { AuthProvider, AuthResult } from "../types";

// Sign in with a one-time code sent to the customer's phone by WhatsApp or SMS, through the store's own Twilio
// account (Twilio Verify makes, sends and checks the code). Not an OAuth provider: the code is asked for and checked
// through /api/customers/phone-code/send, /verify and /complete.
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
      name: "accountSid",
      label: "Twilio Account SID",
      type: "text",
      admin: { description: "In the Twilio Console, on the account's home page. Starts with AC." },
    },
    {
      name: "authToken",
      label: "Twilio Auth Token",
      type: "text",
      admin: { description: "Next to the Account SID in the Twilio Console. Kept secret: it is never shown to visitors or AI tools." },
    },
    {
      name: "verifyServiceSid",
      label: "Twilio Verify Service SID",
      type: "text",
      admin: { description: "In the Twilio Console: Verify → Services → Create new, then copy its Service SID. Starts with VA. Turn on WhatsApp and SMS for the service." },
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
