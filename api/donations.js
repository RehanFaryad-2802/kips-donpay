import { readDB, genId, supabase } from "./_db.js";
import { createHash } from "crypto";

const DONATION_COOLDOWN_MS = 2 * 60 * 60 * 1000;

const makeIdentityHash = (donorName, accountName) => {
  const normalize = (value) => value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  return createHash("sha256")
    .update(`${normalize(donorName)}\0${normalize(accountName)}`)
    .digest("hex");
};

export default async function handler(req, res) {
  if (req.method === "GET") {
    const db = await readDB();
    const { campaignId } = req.query;
    const list = campaignId
      ? db.donations.filter((d) => d.campaignId === campaignId)
      : db.donations;
    return res.status(200).json(list);
  }

  if (req.method === "POST") {
    const { campaignId, donorName, accountName, programme, amount } = req.body || {};
    if (!campaignId || !donorName || !accountName || !programme || !amount) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const donation = { ...req.body, id: genId(), status: "unverified", createdAt: Date.now() };
    const { data, error } = await supabase.rpc("submit_campaign_donation", {
      p_campaign_id: campaignId,
      p_identity_hash: makeIdentityHash(donorName, accountName),
      p_donor_name: donorName.trim(),
      p_account_name: accountName.trim(),
      p_donation: donation,
      p_default_cooldown_ms: DONATION_COOLDOWN_MS,
    });
    if (error) throw error;
    if (!data.allowed) {
      return res.status(429).json({
        error: "Contribution limit reached for this event",
        retryAt: data.retryAt,
        rateLimit: data.rateLimit,
      });
    }
    return res.status(201).json({ ...data.donation, rateLimit: data.rateLimit });
  }

  res.status(405).json({ error: "Method not allowed" });
}