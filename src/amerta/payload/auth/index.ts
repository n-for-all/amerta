import { AppleProvider } from "./providers/apple";
import { FacebookProvider } from "./providers/facebook";
import { GoogleProvider } from "./providers/google";
import { WebAuthnProvider } from "./providers/webauthn";
import { EmailCodeProvider } from "./providers/email-code";
import { PhoneCodeProvider } from "./providers/phone-code";

export const AUTH_PROVIDERS = [
  EmailCodeProvider,
  PhoneCodeProvider,
  GoogleProvider,
  AppleProvider,
  FacebookProvider,
  WebAuthnProvider,
]; // All authentication providers

export function getAuthProvider(slug: string) {
  return AUTH_PROVIDERS.find((a) => a.slug === slug);
}
