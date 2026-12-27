import crypto from "crypto";

export const ALGORITHM = "aes-256-cbc";
export const SECRET_KEY = process.env.ENCRYPTION_SECRET;

/** Order links are sealed with AES-256-GCM: a link that was changed in any way no longer opens */
export const SEALED_ALGORITHM = "aes-256-gcm";
export const SEALED_PREFIX = "v2";

/** The key for sealed links, kept apart from the one older links were encrypted with */
export const sealedKey = () => crypto.createHash("sha256").update(`order-link:${String(process.env.ENCRYPTION_SECRET)}`).digest();

/**
 * Generates a signed key for an order: "v2.<iv>.<data>.<tag>", hex, holding "<id>__<orderId>:<expiresAt>"
 */
export function signOrder(orderIdString: string): string {
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  const expiresAt = Date.now() + thirtyDays;
  const dataToSign = `${orderIdString}:${expiresAt}`;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(SEALED_ALGORITHM, sealedKey(), iv);
  const encrypted = Buffer.concat([cipher.update(dataToSign, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [SEALED_PREFIX, iv.toString("hex"), encrypted.toString("hex"), tag.toString("hex")].join(".");
}
