import { readDB, rateLimitIdentityHash, supabase } from "../_db.js";

const DEFAULT_SPAM_LIMIT_AFTER = 3;
const DEFAULT_SPAM_COOLDOWN_HOURS = 2;

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const { campaignId } = req.query;
  const deviceId = req.headers["x-donor-device-id"];
  if (!campaignId || !deviceId || typeof deviceId !== "string" || deviceId.length > 200) {
    return res.status(400).json({ error: "Event and device are required" });
  }

  const db = await readDB();
  const campaign = db.campaigns.find((item) => item.id === campaignId);
  if (!campaign) return res.status(404).json({ error: "Event not found" });
  const defaultCooldownMs = Math.round(
    (Number(campaign.spamCooldownHours) || DEFAULT_SPAM_COOLDOWN_HOURS) * 60 * 60 * 1000
  );
  const limitAfter = Number(campaign.spamLimitAfter) || DEFAULT_SPAM_LIMIT_AFTER;
  res.setHeader("Cache-Control", "no-store");
  const { data, error } = await supabase
    .from("donation_rate_limits")
    .select("cooldown_override_ms,blocked_until,rate_limit_exempt,accepted_count,updated_at")
    .eq("campaign_id", campaignId)
    .eq("identity_hash", rateLimitIdentityHash(deviceId))
    .maybeSingle();
  if (error) throw error;

  let effectiveBlockedUntil = null;
  if (data && data.accepted_count >= limitAfter && data.blocked_until) {
    effectiveBlockedUntil = data.cooldown_override_ms
      ? data.blocked_until
      : new Date(Date.parse(data.updated_at) + defaultCooldownMs).toISOString();
  }

  return res.status(200).json({
    cooldownMs: data && data.cooldown_override_ms ? data.cooldown_override_ms : defaultCooldownMs,
    limitAfter,
    acceptedCount: data ? data.accepted_count : 0,
    blockedUntil: effectiveBlockedUntil && Date.parse(effectiveBlockedUntil) > Date.now()
      ? effectiveBlockedUntil
      : null,
    exempt: data ? data.rate_limit_exempt : false,
  });
}
