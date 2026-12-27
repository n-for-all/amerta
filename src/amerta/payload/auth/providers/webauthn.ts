import { AuthProvider, AuthResult } from "../types";

import { L } from "@/amerta/i18n/admin";
// WebAuthn is not an OAuth provider - it uses a different flow (registration/authentication API endpoints)
export const WebAuthnProvider: AuthProvider = {
  slug: "webauthn",
  label: "WebAuthn / Passkeys",
  labelKey: "label_webauthnPasskeys",

  settingsFields: [
    {
      name: "rpName",
      label: L("label_relyingPartyName"),
      type: "text",
      admin: {
        description: L("auth_friendlyNameShownDuringRegistrationEG"),
      },
    },
    {
      name: "rpID",
      label: L("auth_relyingPartyIdRpid"),
      type: "text",
      admin: {
        description: L("auth_registrableDomainEGExampleComIfEmpty"),
      },
    },
    {
      name: "allowedOrigins",
      label: L("label_allowedOrigins"),
      type: "array",
      fields: [{ name: "origin", type: "text" }],
      admin: {
        description: L("auth_optionalListOfAllowedOriginsFor"),
      },
    },
    {
      name: "attestationType",
      label: L("label_attestationType"),
      type: "select",
      options: [
        { label: L("label_none"), value: "none" },
        { label: L("label_indirect"), value: "indirect" },
        { label: L("label_direct"), value: "direct" },
      ],
      defaultValue: "direct",
    },
    {
      name: "userVerification",
      label: L("label_userVerification"),
      type: "select",
      options: [
        { label: L("label_required"), value: "required" },
        { label: L("label_preferred"), value: "preferred" },
        { label: L("label_discouraged"), value: "discouraged" },
      ],
      defaultValue: "preferred",
    },
    {
      name: "challengeTTLSeconds",
      label: L("label_challengeTtlSeconds"),
      type: "number",
      admin: {
        description: L("auth_timeToLiveForRegistrationAuthChallengesInSeconds"),
      },
      defaultValue: 300,
    },
  ],

  // WebAuthn doesn't use OAuth redirect flow - authentication happens via API endpoints
  generateAuthUrl: async (): Promise<AuthResult> => {
    return {
      status: "error",
      message: "WebAuthn does not use redirect-based authentication. Use the WebAuthn API endpoints instead.",
    };
  },

  // WebAuthn doesn't use OAuth callback flow - authentication happens via API endpoints
  authenticate: async (): Promise<AuthResult> => {
    return {
      status: "error",
      message: "WebAuthn authentication is handled via dedicated API endpoints, not OAuth callback.",
    };
  },
};

export default WebAuthnProvider;
