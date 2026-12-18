import { readDB, genId, supabase, rateLimitIdentityHash } from "./_db.js";
import { sendAdminPushNotification } from "./_push.js";

const DEFAULT_SPAM_LIMIT_AFTER = 3;
const DEFAULT_SPAM_COOLDOWN_HOURS = 2;

export default async function handler(req, res) {
  if (req.method === "GET") {
    const db = await readDB();
    const { campaignId } = req.query;
    const list = campaignId
      ? db.donations.filter((d) => d.campaignId === campaignId)
      : db.donations;
    if (req.query.summary === "1") {
      return res.status(200).json(list.map((item) => ({
        id: item.id,
        campaignId: item.campaignId,
        donorName: item.donorName,
        semester: item.semester,
        amount: item.amount,
        hasProof: Boolean(item.screenshot),
      })));
    }
    return res.status(200).json(list.map((item) => {
      const donation = { ...item };
      delete donation.rateLimitIdentityHash;
      return donation;
    }));
  }

  if (req.method === "POST") {
    const {
      campaignId, donorName, accountName, rollNumber, programme, semester, amount, deviceId,
      paidVia, cashRecipient, screenshot,
    } = req.body || {};
    if (
      !campaignId ||
      typeof donorName !== "string" ||
      !donorName.trim() ||
      typeof accountName !== "string" ||
      !accountName.trim() ||
      (rollNumber !== undefined && rollNumber !== null && (
        typeof rollNumber !== "string" || rollNumber.length > 100
      )) ||
      typeof programme !== "string" ||
      !programme.trim() ||
      !Number.isSafeInteger(Number(semester)) ||
      Number(semester) < 1 ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0 ||
      typeof deviceId !== "string" ||
      !deviceId.trim() ||
      deviceId.length > 200
    ) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const db = await readDB();
    const campaign = db.campaigns.find((item) => item.id === campaignId);
    if (!campaign) return res.status(404).json({ error: "Event not found" });
    const isCashDonation = paidVia === "Cash";
    if (isCashDonation) {
      const settings = db.siteSettings || {};
      const approvedNames = Array.isArray(settings.cashRecipientNames) ? settings.cashRecipientNames : [];
      const recipient = typeof cashRecipient === "string" ? cashRecipient.trim() : "";
      const isApprovedRecipient = approvedNames.some(
        (name) => typeof name === "string" && name.toLowerCase() === recipient.toLowerCase()
      );
      if (
        settings.cashEnabled !== true ||
        !recipient ||
        recipient.length > 100 ||
        (!isApprovedRecipient && settings.allowCustomCashRecipient !== true)
      ) {
        return res.status(400).json({ error: "Cash donations are unavailable or the recipient is invalid" });
      }
    } else if (typeof screenshot !== "string" || !screenshot) {
      return res.status(400).json({ error: "A payment screenshot is required for digital contributions" });
    }
    const identityHash = rateLimitIdentityHash(deviceId);
    const limitAfter = Number(campaign.spamLimitAfter) || DEFAULT_SPAM_LIMIT_AFTER;
    const cooldownHours = Number(campaign.spamCooldownHours) || DEFAULT_SPAM_COOLDOWN_HOURS;
    const donationFields = { ...req.body };
    delete donationFields.deviceId;
    const donation = {
      ...donationFields,
      rollNumber: typeof rollNumber === "string" ? rollNumber.trim() : "",
      semester: Number(semester),
      screenshot: isCashDonation ? null : screenshot,
      cashRecipient: isCashDonation ? cashRecipient.trim() : "",
      rateLimitIdentityHash: identityHash,
      id: genId(),
      status: "unverified",
      createdAt: Date.now(),
    };
    const { data, error } = await supabase.rpc("submit_campaign_donation", {
      p_campaign_id: campaignId,
      p_identity_hash: identityHash,
      p_donor_name: donorName.trim(),
      p_account_name: accountName.trim(),
      p_donation: donation,
      p_limit_after: limitAfter,
      p_default_cooldown_ms: Math.round(cooldownHours * 60 * 60 * 1000),
    });
    if (error) throw error;
    if (!data.allowed) {
      return res.status(429).json({
        error: "Contribution limit reached for this event",
        retryAt: data.retryAt,
        rateLimit: data.rateLimit,
      });
    }
    const publicDonation = { ...data.donation };
    delete publicDonation.rateLimitIdentityHash;
    try {
      await sendAdminPushNotification(publicDonation, campaign, isCashDonation);
    } catch (notificationError) {
      console.error("Could not send admin push notification:", notificationError.message);
    }
    return res.status(201).json({ ...publicDonation, rateLimit: data.rateLimit });
  }

  res.status(405).json({ error: "Method not allowed" });
}