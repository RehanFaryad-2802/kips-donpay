import { donorIdentityHash, supabase } from "../_db.js";

const DEFAULT_COOLDOWN_MS = 2 * 60 * 60 * 1000;

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const { campaignId, donorName, accountName } = req.query;
  if (!campaignId || !donorName || !accountName) {
    return res.status(400).json({ error: "Event and donor names are required" });
  }

  res.setHeader("Cache-Control", "no-store");
  const { data, error } = await supabase
    .from("donation_rate_limits")
    .select("cooldown_ms,blocked_until,rate_limit_exempt")
    .eq("campaign_id", campaignId)
    .eq("identity_hash", donorIdentityHash(donorName, accountName))
    .maybeSingle();
  if (error) throw error;

  return res.status(200).json({
    cooldownMs: data ? data.cooldown_ms : DEFAULT_COOLDOWN_MS,
    blockedUntil: data ? data.blocked_until : null,
    exempt: data ? data.rate_limit_exempt : false,
  });
}
