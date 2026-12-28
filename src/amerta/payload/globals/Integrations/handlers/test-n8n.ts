import { Integrations } from "@/payload-types";
import { at } from "@/amerta/i18n/admin";

export const testN8N = async (req) => {
  const { orderId } = await req.json!();
  const settings: Integrations = await req.payload.findGlobal({ slug: "integrations" });

  if (!settings.enabled || !settings.webhookUrl) {
    return Response.json({ error: at("integrations_n8nOffOrNoUrl", null, req) }, { status: 400 });
  }

  const order = await req.payload.findByID({
    collection: "orders",
    id: orderId,
    // As the real event sends it: not populated (a populated payment method carries the gateway's keys)
    depth: 0,
  });

  try {
    const response = await fetch(settings.webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.secretToken}`,
      },
      body: JSON.stringify({ ...order, _isTest: true }),
    });
    return Response.json({ success: response.ok, output: await response.text() });
  } catch (e: any) {
    console.error("Error sending to n8n:", e);
    return Response.json({ error: at("integrations_n8nSendFailed", { error: e.message }, req) }, { status: 500 });
  }
};
