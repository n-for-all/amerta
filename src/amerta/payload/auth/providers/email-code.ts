import { AuthProvider, AuthResult } from "../types";

// Sign in with a one-time code sent by email: no password needed. Not an OAuth provider: the code is asked for and
// checked through /api/customers/login-code/send and /api/customers/login-code/verify.
export const EmailCodeProvider: AuthProvider = {
  slug: "email-code",
  label: "Email code",

  settingsFields: [
    {
      name: "default",
      label: "Open the login page on code sign-in",
      type: "checkbox",
      defaultValue: true,
      admin: {
        description: "Customers are asked for their email and get a 6-digit code. Signing in with a password stays one click away.",
      },
    },
    {
      name: "createAccounts",
      label: "Create an account for a new email",
      type: "checkbox",
      defaultValue: true,
      admin: {
        description: "When someone without an account enters the code, an account is made for them. Unticked, only existing customers can sign in with a code.",
      },
    },
  ],

  generateAuthUrl: async (): Promise<AuthResult> => ({ status: "error", message: "Email codes are sent and checked through their own endpoints." }),
  authenticate: async (): Promise<AuthResult> => ({ status: "error", message: "Email codes are sent and checked through their own endpoints." }),
};

export default EmailCodeProvider;
