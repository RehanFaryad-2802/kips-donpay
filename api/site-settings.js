import { readDB, writeDB, requireAdmin } from "./_db.js";

const DEFAULT_SETTINGS = {
  socialLinks: [],
  homeHeading: "What's happening on Kips Collage Skp",
  homeParagraph: "Pick an event, scan the QR code, send what you can, then log it below.",
  defaultSpamLimitAfter: 3,
  defaultSpamCooldownHours: 2,
  defaultProgrammeOptions: ["IT", "BBA", "Literature", "CS", "Software Engineering", "Electrical Engineering", "MBA", "AI"],
  defaultGoal: 0,
  defaultPerPersonAmount: 0,
  defaultOriginalPerPersonAmount: 0,
  cashEnabled: false,
  cashRecipientNames: [],
  allowCustomCashRecipient: false,
};

export default async function handler(req, res) {
  if (req.method === "GET") {
    const db = await readDB();
    return res.status(200).json({ ...DEFAULT_SETTINGS, ...(db.siteSettings || {}) });
  }

  if (req.method === "PATCH") {
    if (!requireAdmin(req, res)) return;
    const body = req.body || {};
    const db = await readDB();
    const currentSettings = { ...DEFAULT_SETTINGS, ...(db.siteSettings || {}) };
    const socialLinks = body.socialLinks === undefined ? currentSettings.socialLinks : body.socialLinks;
    const defaultSpamLimitAfter = body.defaultSpamLimitAfter === undefined
      ? currentSettings.defaultSpamLimitAfter
      : Number(body.defaultSpamLimitAfter);
    const defaultSpamCooldownHours = body.defaultSpamCooldownHours === undefined
      ? currentSettings.defaultSpamCooldownHours
      : Number(body.defaultSpamCooldownHours);
    const defaultProgrammeOptions = body.defaultProgrammeOptions === undefined
      ? currentSettings.defaultProgrammeOptions
      : body.defaultProgrammeOptions;
    const defaultGoal = body.defaultGoal === undefined ? currentSettings.defaultGoal : Number(body.defaultGoal);
    const defaultPerPersonAmount = body.defaultPerPersonAmount === undefined
      ? currentSettings.defaultPerPersonAmount
      : Number(body.defaultPerPersonAmount);
    const defaultOriginalPerPersonAmount = body.defaultOriginalPerPersonAmount === undefined
      ? currentSettings.defaultOriginalPerPersonAmount
      : Number(body.defaultOriginalPerPersonAmount);
    const cashEnabled = body.cashEnabled === undefined ? currentSettings.cashEnabled : body.cashEnabled;
    const cashRecipientNames = body.cashRecipientNames === undefined
      ? currentSettings.cashRecipientNames
      : body.cashRecipientNames;
    const allowCustomCashRecipient = body.allowCustomCashRecipient === undefined
      ? currentSettings.allowCustomCashRecipient
      : body.allowCustomCashRecipient;
    if (
      !Array.isArray(socialLinks) ||
      socialLinks.some((link) => {
        if (typeof link !== "string" || !link.trim()) return true;
        try {
          const parsed = new URL(link);
          return parsed.protocol !== "https:" && parsed.protocol !== "http:";
        } catch (error) {
          return true;
        }
      })
    ) {
      return res.status(400).json({ error: "Social links must be valid HTTP or HTTPS URLs" });
    }

    if (
      (body.homeHeading !== undefined && (typeof body.homeHeading !== "string" || body.homeHeading.length > 300)) ||
      (body.homeParagraph !== undefined && (typeof body.homeParagraph !== "string" || body.homeParagraph.length > 3000))
    ) {
      return res.status(400).json({ error: "Homepage text is too long or invalid" });
    }
    if (
      !Number.isInteger(defaultSpamLimitAfter) ||
      defaultSpamLimitAfter < 1 ||
      defaultSpamLimitAfter > 100 ||
      !Number.isFinite(defaultSpamCooldownHours) ||
      defaultSpamCooldownHours < 1 ||
      defaultSpamCooldownHours > 720 ||
      !Array.isArray(defaultProgrammeOptions) ||
      defaultProgrammeOptions.length > 100 ||
      defaultProgrammeOptions.some((option) => (
        typeof option !== "string" || !option.trim() || option.length > 80
      )) ||
      [defaultGoal, defaultPerPersonAmount, defaultOriginalPerPersonAmount].some((amount) => (
        !Number.isFinite(amount) || amount < 0
      )) ||
      typeof cashEnabled !== "boolean" ||
      typeof allowCustomCashRecipient !== "boolean" ||
      !Array.isArray(cashRecipientNames) ||
      cashRecipientNames.length > 100 ||
      (cashEnabled && cashRecipientNames.length === 0) ||
      cashRecipientNames.some((name) => typeof name !== "string" || !name.trim() || name.length > 100)
    ) {
      return res.status(400).json({ error: "Event defaults are invalid" });
    }

    const settings = {
      ...currentSettings,
      socialLinks: [...new Set(socialLinks.map((link) => link.trim()))],
      homeHeading: body.homeHeading === undefined ? currentSettings.homeHeading : body.homeHeading,
      homeParagraph: body.homeParagraph === undefined ? currentSettings.homeParagraph : body.homeParagraph,
      defaultSpamLimitAfter,
      defaultSpamCooldownHours,
      defaultProgrammeOptions: [...new Set(defaultProgrammeOptions.map((option) => option.trim()))],
      defaultGoal,
      defaultPerPersonAmount,
      defaultOriginalPerPersonAmount,
      cashEnabled,
      cashRecipientNames: [...new Map(cashRecipientNames.map((name) => [name.trim().toLowerCase(), name.trim()])).values()],
      allowCustomCashRecipient,
    };
    await writeDB({ ...db, siteSettings: settings });
    return res.status(200).json(settings);
  }

  return res.status(405).json({ error: "Method not allowed" });
}
