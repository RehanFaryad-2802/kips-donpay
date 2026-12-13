import { readDB, requireAdmin, supabase } from "../_db.js";

const DEFAULT_SPAM_LIMIT_AFTER = 3;

const toResponse = (row) => ({
  campaignId: row.campaign_id,
  identityHash: row.identity_hash,
  donorName: row.donor_name,
  accountName: row.account_name,
  acceptedCount: row.accepted_count,
  cooldownMs: row.cooldown_ms,
  cooldownOverrideMs: row.cooldown_override_ms,
  blockedUntil: row.blocked_until,
  exempt: row.rate_limit_exempt,
  removedFromAdmin: row.removed_from_admin,
});

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "PATCH") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!requireAdmin(req, res)) return;

  if (req.method === "GET") {
    const { campaignId } = req.query;
    if (!campaignId) return res.status(400).json({ error: "Event is required" });
    const db = await readDB();
    const campaign = db.campaigns.find((item) => item.id === campaignId);
    if (!campaign) return res.status(404).json({ error: "Event not found" });
    const { data, error } = await supabase
      .from("donation_rate_limits")
      .select("campaign_id,identity_hash,donor_name,account_name,accepted_count,cooldown_ms,cooldown_override_ms,blocked_until,rate_limit_exempt,removed_from_admin")
      .eq("campaign_id", campaignId)
      .gte("accepted_count", Number(campaign.spamLimitAfter) || DEFAULT_SPAM_LIMIT_AFTER)
      .eq("removed_from_admin", false)
      .order("accepted_count", { ascending: false });
    if (error) throw error;
    return res.status(200).json(data.map(toResponse));
  }

  const { campaignId, identityHash, cooldownHours, exempt, removeFromAdmin } = req.body || {};
  if (!campaignId || !identityHash) {
    return res.status(400).json({ error: "Event and donor are required" });
  }

  if (removeFromAdmin === true) {
    const { data, error } = await supabase.rpc("remove_spam_donor_from_admin", {
      p_campaign_id: campaignId,
      p_identity_hash: identityHash,
    });
    if (error) throw error;
    if (!data.found) return res.status(404).json({ error: "Spam record not found" });
    const { data: row, error: rowError } = await supabase
      .from("donation_rate_limits")
      .select("campaign_id,identity_hash,donor_name,account_name,accepted_count,cooldown_ms,cooldown_override_ms,blocked_until,rate_limit_exempt,removed_from_admin")
      .eq("campaign_id", campaignId)
      .eq("identity_hash", identityHash)
      .single();
    if (rowError) throw rowError;
    return res.status(200).json({ ...toResponse(row), removedDonationIds: data.removedDonationIds || [] });
  }

  let updates;
  if (exempt === true) {
    updates = { rate_limit_exempt: true, blocked_until: null, updated_at: new Date().toISOString() };
  } else if (Number.isFinite(Number(cooldownHours)) && Number(cooldownHours) >= 1 && Number(cooldownHours) <= 720) {
    const cooldownMs = Math.round(Number(cooldownHours) * 60 * 60 * 1000);
    updates = {
      cooldown_ms: cooldownMs,
      cooldown_override_ms: cooldownMs,
      blocked_until: new Date(Date.now() + cooldownMs).toISOString(),
      rate_limit_exempt: false,
      updated_at: new Date().toISOString(),
    };
  } else {
    return res.status(400).json({ error: "Timer must be between 1 and 720 hours" });
  }

  const { data, error } = await supabase
    .from("donation_rate_limits")
    .update(updates)
    .eq("campaign_id", campaignId)
    .eq("identity_hash", identityHash)
    .select("campaign_id,identity_hash,donor_name,account_name,accepted_count,cooldown_ms,cooldown_override_ms,blocked_until,rate_limit_exempt,removed_from_admin")
    .single();
  if (error) throw error;
  return res.status(200).json(toResponse(data));
}
