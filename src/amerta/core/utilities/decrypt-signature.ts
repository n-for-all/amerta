import crypto from "crypto";
import { ALGORITHM, SECRET_KEY, SEALED_ALGORITHM, SEALED_PREFIX, sealedKey } from "./sign-order";

/**
 * Links made before order links were sealed (encrypted only, "<iv>:<data>") still open until this date, so links
 * already sent by email keep working for their 30 days. After it only sealed links open.
 */
const OLD_LINKS_UNTIL = Date.parse("2027-01-27T00:00:00Z");

/** What every order key holds: "<order id>__<order number>:<expires at>" */
const KEY_CONTENT = /^[a-f0-9]{24}__[^:\s]{1,64}:\d{13}$/;

function openSealed(parts: string[]): string | null {
  const [, ivHex, dataHex, tagHex] = parts;
  if (!/^[a-f0-9]{24}$/.test(ivHex!) || !/^[a-f0-9]{32}$/.test(tagHex!) || !/^(?:[a-f0-9]{2})+$/.test(dataHex!)) return null;
  const decipher = crypto.createDecipheriv(SEALED_ALGORITHM, sealedKey(), Buffer.from(ivHex!, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex!, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex!, "hex")), decipher.final()]).toString("utf8");
}

function openOld(parts: string[]): string | null {
  if (Date.now() >= OLD_LINKS_UNTIL) return null;
  const KEY = crypto.createHash("sha256").update(String(SECRET_KEY)).digest();
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, Buffer.from(parts[0]!, "hex"));
  const text = Buffer.concat([decipher.update(Buffer.from(parts[1]!, "hex")), decipher.final()]).toString("utf8");
  // An old link never lasts past the cut-off date, whatever it says
  const expiresAt = parseInt(text.split(":")[1] || "0", 10);
  return expiresAt <= OLD_LINKS_UNTIL ? text : null;
}

/**
 * Opens an order key and returns "<id>__<orderId>:<expiresAt>", or null. Every kind of failure gives the same null,
 * so the answer says nothing about why a key was refused.
 */
export function decryptSignature(providedSignature: string): string | null {
  try {
    const sealed = providedSignature.split(".");
    const old = providedSignature.split(":");
    const text = sealed.length === 4 && sealed[0] === SEALED_PREFIX ? openSealed(sealed) : old.length === 2 ? openOld(old) : null;
    return text && KEY_CONTENT.test(text) ? text : null;
  } catch {
    return null;
  }
}
