/**
 * @module Collections/Customers/Handlers
 * @title Verify Email Handler
 * @description This handler verifies the customer's email. It validates the request, checks token validity, and sends a verification email accordingly.
 */

import { getURL } from "@/amerta/utilities/getURL";
import { sendVerificationEmail } from "@/amerta/utilities/emails/sendVerificationEmail";
import crypto from "crypto";
import { clientIp, normalEmail, tooOften } from "./login-code";

export const verifyEmail = async (req) => {
  const { email, triggerVerification } = req.json ? await req.json() : {};

  if (!triggerVerification || !email || typeof email !== "string") {
    return Response.json({ error: "Missing required fields" }, { status: 400 });
  }
  // Each call emails the address: a few an hour per address and per visitor, so it can't be used to flood an inbox
  if (tooOften(`verify-ip:${clientIp(req)}`, 3, 20) || tooOften(`verify:${normalEmail(email)}`, 1, 5)) {
    return Response.json({ error: "Please wait a minute before asking for another email." }, { status: 429 });
  }

  try {
    const result = await req.payload.find({
      collection: "customers",
      where: {
        email: { equals: email },
      },
    });

    const user = result.docs[0];

    if (!user) {
      return Response.json({ message: "If an account exists, a verification email has been sent." });
    }

    if (user._verified) {
      return Response.json({ message: "If an account exists, a verification email has been sent." });
    }

    const verificationToken = crypto.randomBytes(20).toString("hex");

    await req.payload.update({
      collection: "customers",
      id: user.id,
      data: {
        _verificationToken: verificationToken,
      },
    });

    const defaultLocale = (req.payload.config.localization as { defaultLocale: string })?.defaultLocale || "en";

    const locale = req.locale || defaultLocale;
    const verifyUrl = getURL(`/verify-email?token=${verificationToken}`, locale);

    await sendVerificationEmail(user, verifyUrl);

    return Response.json({ message: "If an account exists, a verification email has been sent." });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
};
