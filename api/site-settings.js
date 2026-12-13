import { readDB, writeDB, requireAdmin } from "./_db.js";

const DEFAULT_SETTINGS = { socialLinks: [] };

export default async function handler(req, res) {
  if (req.method === "GET") {
    const db = await readDB();
    return res.status(200).json(db.siteSettings || DEFAULT_SETTINGS);
  }

  if (req.method === "PATCH") {
    if (!requireAdmin(req, res)) return;
    const { socialLinks } = req.body || {};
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

    const db = await readDB();
    const settings = { socialLinks: [...new Set(socialLinks.map((link) => link.trim()))] };
    await writeDB({ ...db, siteSettings: settings });
    return res.status(200).json(settings);
  }

  return res.status(405).json({ error: "Method not allowed" });
}
