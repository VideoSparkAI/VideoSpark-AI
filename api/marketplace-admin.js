const crypto = require("crypto");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "PATCH"].includes(req.method)) {
    res.setHeader("Allow", "GET, PATCH");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const expected = process.env.MARKETPLACE_ADMIN_TOKEN || "";
  const supplied = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!expected || !supplied) return res.status(401).json({ error: "Admin authentication required." });
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Invalid admin token." });
  }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: "Database service is not configured." });
  const base = url.replace(/\/$/, "") + "/rest/v1/marketplace_submissions";
  const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
  try {
    if (req.method === "GET") {
      const r = await fetch(base + "?select=id,seller_name,seller_email,product_title,category,description,product_url,price_paise,requested_affiliate_commission_bps,platform_fee_bps,seller_share_bps,status,created_at&order=created_at.desc&limit=100", { headers });
      if (!r.ok) throw new Error("Database read failed: " + r.status);
      return res.status(200).json({ submissions: await r.json() });
    }
    const body = req.body || {};
    const id = typeof body.id === "string" ? body.id : "";
    const status = body.status;
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["approved", "rejected", "paused", "pending"].includes(status)) {
      return res.status(400).json({ error: "Valid submission id and status are required." });
    }
    const r = await fetch(base + "?id=eq." + encodeURIComponent(id), {
      method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify({ status, reviewed_at: status === "pending" ? null : new Date().toISOString() })
    });
    if (!r.ok) throw new Error("Database update failed: " + r.status);
    const rows = await r.json();
    if (!rows.length) return res.status(404).json({ error: "Submission not found." });
    return res.status(200).json({ submission: rows[0] });
  } catch (error) {
    console.error("Marketplace admin error:", error);
    return res.status(502).json({ error: "Marketplace admin request failed." });
  }
};
