import { readDB, writeDB, requireAdmin } from "./_db.js";

const DEFAULT_SETTINGS = {
  socialLinks: [],
  homeHeading: "What's happening on Kips Collage Skp",
  homeParagraph: "Pick an event, scan the QR code, send what you can, then log it below.",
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

    const settings = {
      ...currentSettings,
      socialLinks: [...new Set(socialLinks.map((link) => link.trim()))],
      homeHeading: body.homeHeading === undefined ? currentSettings.homeHeading : body.homeHeading,
      homeParagraph: body.homeParagraph === undefined ? currentSettings.homeParagraph : body.homeParagraph,
    };
    await writeDB({ ...db, siteSettings: settings });
    return res.status(200).json(settings);
  }

  return res.status(405).json({ error: "Method not allowed" });
}
