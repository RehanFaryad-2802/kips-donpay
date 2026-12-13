// Shared helper used by every /api function. Replaces the old data.json
// file-based storage with a single row in Supabase (a free hosted Postgres
// database) so it survives serverless restarts and Vercel deploys.
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

export const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

export const genId = () => crypto.randomBytes(6).toString("hex");

export const donorIdentityHash = (donorName, accountName) => {
  const normalize = (value) => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  return crypto.createHash("sha256")
    .update(`${normalize(donorName)}\0${normalize(accountName)}`)
    .digest("hex");
};

export async function readDB() {
  const { data, error } = await supabase
    .from("campus_fund")
    .select("*")
    .eq("id", 1)
    .single();
  if (error || !data) return { campaigns: [], donations: [] };
  return {
    campaigns: data.campaigns || [],
    donations: data.donations || [],
    siteSettings: data.site_settings || undefined,
  };
}

export async function writeDB(db) {
  const updates = { campaigns: db.campaigns, donations: db.donations };
  if (db.siteSettings !== undefined) updates.site_settings = db.siteSettings;
  const { error } = await supabase
    .from("campus_fund")
    .update(updates)
    .eq("id", 1);
  if (error) throw error;
}

// Returns true if the request is authorized as admin. Sends the 401 itself
// and returns false when it isn't, so callers can just `if (!requireAdmin(req, res)) return;`
export function requireAdmin(req, res) {
  if (req.headers["x-admin-key"] !== process.env.ADMIN_KEY) {
    res.status(401).json({ error: "Admin access required" });
    return false;
  }
  return true;
}