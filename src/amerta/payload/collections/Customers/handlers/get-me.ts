/**
 * @module Collections/Customers/Handlers
 * @title Get Me Handler
 * @description This handler retrieves the authenticated customer's information. It validates the request, checks token validity, and fetches the customer data accordingly.
 */

import { PayloadRequest } from "payload";
import jwt from "jsonwebtoken";
import { CUSTOMER_AUTH_TOKEN } from "@/amerta/constants";
import { cookies } from "next/headers";

export const getMeHandler = async (req: PayloadRequest) => {
  try {
    let token: string | null = null;
    const cookieHeader = await cookies();
    if (cookieHeader) {
      token = cookieHeader.get(CUSTOMER_AUTH_TOKEN)?.value || null;
    }

    if (!token) {
      return Response.json({ message: "No token provided" }, { status: 401 });
    }

    let userId: string;
    try {
      const decoded = jwt.verify(token, req.payload.secret) as { id: string; collection: string };
      // Staff sign-in tokens are signed with the same secret: a staff account's id must not open the customer with that id
      if (decoded.collection !== "customers") return Response.json({ message: "Invalid Token" }, { status: 403 });
      userId = decoded.id;
    } catch (err) {
      return Response.json({ message: "Invalid Token" }, { status: 403 });
    }

    const customer = await req.payload.findByID({
      collection: "customers",
      id: userId,
      depth: 2,
    });

    if (!customer) {
      return Response.json({ message: "Customer not found" }, { status: 404 });
    }

    return Response.json({ customer });
  } catch (error: any) {
    console.error("Error fetching customer data:", error);
    return Response.json({ message: "Error fetching customer data", error: error.message }, { status: 500 });
  }
};
