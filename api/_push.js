import webpush from "web-push";
import { supabase } from "./_db.js";

export async function sendAdminPushNotification(donation, campaign, isCashDonation) {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    console.warn("Web push is not configured; skipping the admin notification.");
    return;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  const { data: subscriptions, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, subscription");
  if (error) throw error;
  if (!subscriptions.length) return;

  const payload = JSON.stringify({
    title: isCashDonation ? "Cash contribution received" : "Payment proof received",
    body: `${donation.donorName} · Semester ${donation.semester} · Rs ${Number(donation.amount).toLocaleString("en-PK")}`,
    url: "/?admin=1",
  });

  await Promise.all(subscriptions.map(async ({ endpoint, subscription }) => {
    try {
      await webpush.sendNotification(subscription, payload, { TTL: 86400 });
    } catch (deliveryError) {
      if (deliveryError.statusCode === 404 || deliveryError.statusCode === 410) {
        const { error: deleteError } = await supabase
          .from("push_subscriptions")
          .delete()
          .eq("endpoint", endpoint);
        if (deleteError) console.error("Could not remove an expired push subscription:", deleteError.message);
        return;
      }
      console.error("Admin push delivery failed:", deliveryError.statusCode || deliveryError.message);
    }
  }));
}
