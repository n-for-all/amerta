import { AuthProvider, AuthResult } from "../types";

import { L } from "@/amerta/i18n/admin";
// Sign in with a one-time code sent by email: no password needed. Not an OAuth provider: the code is asked for and
// checked through /api/customers/login-code/send and /api/customers/login-code/verify.
export const EmailCodeProvider: AuthProvider = {
  slug: "email-code",
  label: "Email code",
  labelKey: "label_emailCode",

  settingsFields: [
    {
      name: "default",
      label: L("auth_openTheLoginPageOnCode"),
      type: "checkbox",
      defaultValue: true,
      admin: {
        description: L("auth_customersAreAskedForTheirEmail"),
      },
    },
    {
      name: "createAccounts",
      label: L("auth_createAnAccountForANew"),
      type: "checkbox",
      defaultValue: true,
      admin: {
        description: L("auth_whenSomeoneWithoutAnAccountEnters"),
      },
    },
  ],

  generateAuthUrl: async (): Promise<AuthResult> => ({ status: "error", message: "Email codes are sent and checked through their own endpoints." }),
  authenticate: async (): Promise<AuthResult> => ({ status: "error", message: "Email codes are sent and checked through their own endpoints." }),
};

export default EmailCodeProvider;
