import { Field, PayloadRequest } from "payload";
export type AuthResult =
  | {
      status: "success";
      user: {
        email: string;
        name?: string;
        avatar?: string;
        id?: string;
      };
      tokens?: { accessToken?: string; idToken?: string };
    }
  | {
      status: "redirect";
      url: string;
      cookiesToSet?: {
        name: string;
        value: string;
        options?: { secure?: boolean; httpOnly?: boolean; maxAge?: number };
      }[];
    }
  | {
      status: "error";
      message: string;
    };

export interface AuthProvider {
  slug: string;
  label: string;
  /** Admin dictionary key for the name, when it is a word rather than a brand (shown in the staff member's language) */
  labelKey?: import("@/amerta/i18n/admin").AdminKey;

  settingsFields: Field[];

  generateAuthUrl: (args: { req: PayloadRequest; settings: any; redirectUri: string; locale?: string }) => Promise<AuthResult>;

  authenticate: (args: { req: PayloadRequest; settings: any; searchParams: URLSearchParams; cookies: Map<string, string>; redirectUri: string; locale?: string }) => Promise<AuthResult>;
}
