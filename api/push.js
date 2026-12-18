import { requireAdmin, supabase } from "./_db.js";

const isValidEndpoint = (endpoint) => {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  try {
    return new URL(endpoint).protocol === "https:";
  } catch (error) {
    return false;
  }
};

const isConfigured = () => Boolean(
  process.env.VAPID_PUBLIC_KEY &&
  process.env.VAPID_PRIVATE_KEY &&
  process.env.VAPID_SUBJECT
);

export default async function handler(req, res) {
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      configured: isConfigured(),
      publicKey: process.env.VAPID_PUBLIC_KEY || "",
    });
  }

  if (!["POST", "DELETE"].includes(req.method)) {
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!requireAdmin(req, res)) return;

  if (req.method === "POST") {
    const { subscription } = req.body || {};
    if (
      !subscription ||
      !isValidEndpoint(subscription.endpoint) ||
      typeof subscription.keys?.p256dh !== "string" ||
      typeof subscription.keys?.auth !== "string"
    ) {
      return res.status(400).json({ error: "A valid push subscription is required" });
    }
    if (!isConfigured()) {
      return res.status(503).json({ error: "Phone push notifications are not configured on the server" });
    }

    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        { endpoint: subscription.endpoint, subscription },
        { onConflict: "endpoint" }
      );
    if (error) {
      console.error("Could not save an admin push subscription:", error.message);
      return res.status(500).json({ error: "Could not save this phone's push subscription" });
    }
    return res.status(200).json({ ok: true });
  }

  const { endpoint } = req.body || {};
  if (!isValidEndpoint(endpoint)) {
    return res.status(400).json({ error: "A valid push endpoint is required" });
  }
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint);
  if (error) {
    console.error("Could not remove an admin push subscription:", error.message);
    return res.status(500).json({ error: "Could not disable phone notifications" });
  }
  return res.status(200).json({ ok: true });
}
