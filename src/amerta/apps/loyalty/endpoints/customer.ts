import { Endpoint, PayloadRequest } from "payload";
import {
  getLoyaltySettings,
  getCustomerLoyaltyAccount,
  calculateTier,
} from "../services/loyaltyEngine";
import { isStaff } from "@/amerta/access/checkRole";

export const getCustomerLoyaltyStatusEndpoint: Endpoint = {
  path: "/loyalty/customer-status",
  method: "get",
  handler: async (req: PayloadRequest) => {
    try {
      const url = new URL(req.url || "", "http://localhost");
      // A customer sees only their own points and history; staff may look up any customer. Anyone else, and a
      // customer asking about someone else, gets the programme's settings only (the customerId in the address
      // was trusted before, so anyone could read any customer's points and history).
      const collection = (req.user as { collection?: string } | null)?.collection;
      const asked = url.searchParams.get("customerId");
      let customerId: string | null = null;
      if (isStaff(req.user)) customerId = asked;
      else if (collection === "customers" && (!asked || asked === String(req.user!.id))) customerId = String(req.user!.id);

      const settings = await getLoyaltySettings(req.payload);

      if (!customerId) {
        return Response.json({
          isLoggedIn: false,
          settings: {
            enabled: settings.enabled,
            earningRate: settings.earningRate,
            redemptionRate: settings.redemptionRate,
            minRedeemPoints: settings.minRedeemPoints,
            maxRedeemPoints: settings.maxRedeemPoints,
            welcomeBonus: settings.welcomeBonus,
            productPointsMessage: settings.productPointsMessage,
            checkoutPointsMessage: settings.checkoutPointsMessage,
            checkoutEarnMessage: settings.checkoutEarnMessage,
          },
          tiers: settings.tiers,
        });
      }

      const account = await getCustomerLoyaltyAccount(customerId, req.payload);
      const currentTier =
        settings.tiers.find((t) => t.slug === account.tierSlug) ||
        calculateTier(account.lifetimePoints, settings.tiers);

      // Determine next tier
      const sortedTiers = [...settings.tiers].sort((a, b) => a.minPoints - b.minPoints);
      const nextTier = sortedTiers.find((t) => t.minPoints > account.lifetimePoints) || null;
      const pointsToNextTier = nextTier ? nextTier.minPoints - account.lifetimePoints : 0;

      return Response.json({
        isLoggedIn: true,
        customerId,
        account,
        currentTier,
        nextTier,
        pointsToNextTier,
        settings: {
          enabled: settings.enabled,
          earningRate: settings.earningRate,
          redemptionRate: settings.redemptionRate,
          minRedeemPoints: settings.minRedeemPoints,
          maxRedeemPoints: settings.maxRedeemPoints,
          welcomeBonus: settings.welcomeBonus,
          productPointsMessage: settings.productPointsMessage,
          checkoutPointsMessage: settings.checkoutPointsMessage,
          checkoutEarnMessage: settings.checkoutEarnMessage,
        },
        tiers: settings.tiers,
      });
    } catch (err: any) {
      console.error("[CustomerLoyaltyStatus Error]:", err);
      return Response.json({ error: err.message }, { status: 500 });
    }
  },
};
