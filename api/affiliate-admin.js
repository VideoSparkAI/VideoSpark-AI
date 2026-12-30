const crypto = require("crypto");
const ADMIN_EMAIL = (process.env.MARKETPLACE_ADMIN_EMAIL || "videosparkai.support@gmail.com").trim().toLowerCase();
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "PATCH"].includes(req.method)) { res.setHeader("Allow", "GET, PATCH"); return res.status(405).json({ error: "Method not allowed" }); }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: "Affiliate service is not configured." });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return res.status(401).json({ error: "Admin login required." });
  const base = url.replace(/\/$/, ""), headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
  try {
    const auth = await fetch(base + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + token } });
    if (!auth.ok) return res.status(401).json({ error: "Admin session invalid or expired." });
    const user = await auth.json();
    if (String(user.email || "").trim().toLowerCase() !== ADMIN_EMAIL) return res.status(403).json({ error: "Admin access denied." });
    const table = name => base + "/rest/v1/" + name;
    if (req.method === "GET") {
      const specs = [
        ["applications", "affiliate_applications", "select=id,name,email,country,promotion_platform,audience_size,status,created_at,reviewed_at&order=created_at.desc&limit=100"],
        ["affiliates", "affiliates", "select=id,application_id,name,email,referral_code,commission_rate_bps,status,created_at&order=created_at.desc&limit=100"],
        ["clicks", "affiliate_clicks", "select=id,affiliate_id,referral_code,landing_path,created_at&order=created_at.desc&limit=100"],
        ["referrals", "affiliate_referrals", "select=id,affiliate_id,referral_code,customer_ref,attributed_at,expires_at,status&order=attributed_at.desc&limit=100"],
        ["commissions", "affiliate_commissions", "select=id,order_id,affiliate_id,commission_rate_bps,commission_amount_paise,status,created_at&order=created_at.desc&limit=100"]
      ];
      const results = await Promise.all(specs.map(async ([label, name, query]) => {
        const r = await fetch(table(name) + "?" + query, { headers });
        if (!r.ok) throw new Error(name + " read failed: " + r.status);
        return [label, await r.json()];
      }));
      return res.status(200).json(Object.fromEntries(results));
    }
    const body = req.body || {}, id = typeof body.id === "string" ? body.id : "", status = body.status;
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["approved", "rejected"].includes(status)) return res.status(400).json({ error: "Valid application id and status are required." });
    if (status === "approved") {
      const find = await fetch(table("affiliate_applications") + "?select=id,name,email,status&id=eq." + encodeURIComponent(id) + "&limit=1", { headers });
      if (!find.ok) throw new Error("Application lookup failed: " + find.status);
      const rows = await find.json();
      if (!rows.length) return res.status(404).json({ error: "Application not found." });
      const app = rows[0];
      if (app.status !== "approved") {
        const code = ("VS" + crypto.randomBytes(5).toString("hex")).toUpperCase();
        const created = await fetch(table("affiliates") + "?on_conflict=application_id", { method: "POST", headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ application_id: id, name: app.name, email: app.email, referral_code: code, commission_rate_bps: 0, status: "active" }) });
        if (!created.ok) { const detail = await created.text(); console.error("Affiliate creation failed:", created.status, detail.slice(0, 400)); return res.status(409).json({ error: "Affiliate account could not be created. Check whether this email already has an affiliate account." }); }
      }
    }
    const update = await fetch(table("affiliate_applications") + "?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify({ status, reviewed_at: new Date().toISOString() }) });
    if (!update.ok) throw new Error("Application update failed: " + update.status);
    const updated = await update.json();
    if (!updated.length) return res.status(404).json({ error: "Application not found." });
    return res.status(200).json({ application: updated[0] });
  } catch (error) {
    console.error("Affiliate admin error:", error);
    return res.status(502).json({ error: "Affiliate admin request failed." });
  }
};