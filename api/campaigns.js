import { readDB, writeDB, requireAdmin, genId } from "./_db.js";

export default async function handler(req, res) {
  if (req.method === "GET") {
    const db = await readDB();
    return res.status(200).json(db.campaigns);
  }

  if (req.method === "POST") {
    if (!requireAdmin(req, res)) return;
    const body = req.body || {};
    if (
      (body.spamLimitAfter !== undefined &&
        (!Number.isInteger(Number(body.spamLimitAfter)) || Number(body.spamLimitAfter) < 1 || Number(body.spamLimitAfter) > 100)) ||
      (body.spamCooldownHours !== undefined &&
        (!Number.isFinite(Number(body.spamCooldownHours)) || Number(body.spamCooldownHours) < 1 || Number(body.spamCooldownHours) > 720)) ||
      (body.perPersonAmount !== undefined &&
        (!Number.isFinite(Number(body.perPersonAmount)) || Number(body.perPersonAmount) < 0)) ||
      (body.originalPerPersonAmount !== undefined &&
        (!Number.isFinite(Number(body.originalPerPersonAmount)) || Number(body.originalPerPersonAmount) < 0))
    ) {
      return res.status(400).json({ error: "Event amounts or spam protection settings are invalid" });
    }
    const db = await readDB();
    const campaign = {
      ...body,
      id: genId(),
      originalPerPersonAmount: Number(body.originalPerPersonAmount) || 0,
      spamLimitAfter: Number(body.spamLimitAfter) || 3,
      spamCooldownHours: Number(body.spamCooldownHours) || 2,
      images: body.images || [],
      closed: false,
      createdAt: Date.now(),
    };
    db.campaigns.unshift(campaign);
    await writeDB(db);
    return res.status(201).json(campaign);
  }

  res.status(405).json({ error: "Method not allowed" });
}
