module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "PATCH"].includes(req.method)) { res.setHeader("Allow", "GET, PATCH"); return res.status(405).json({ error: "Method not allowed" }); }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowedEmail = (process.env.MARKETPLACE_ADMIN_EMAIL || "videosparkai.support@gmail.com").trim().toLowerCase();
  if (!url || !key) return res.status(503).json({ error: "Database service is not configured." });
  const token = (req.headers.authorization || "").replace(/^Bearer\\s+/i, "").trim();
  if (!token) return res.status(401).json({ error: "Admin login required." });
  try {
    const auth = await fetch(url.replace(/\\/$/, "") + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + token } });
    if (!auth.ok) return res.status(401).json({ error: "Admin session invalid or expired." });
    const user = await auth.json();
    if (String(user.email || "").trim().toLowerCase() !== allowedEmail) return res.status(403).json({ error: "Admin access denied." });
    const base = url.replace(/\\/$/, "") + "/rest/v1/marketplace_submissions";
    const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
    if (req.method === "GET") {
      const r = await fetch(base + "?select=id,seller_name,seller_email,product_title,category,description,product_url,price_paise,requested_affiliate_commission_bps,platform_fee_bps,seller_share_bps,status,created_at,verification_document_path&order=created_at.desc&limit=100", { headers });
      if (!r.ok) throw new Error("Database read failed: " + r.status);
      const submissions = await r.json();
      const enriched = await Promise.all(submissions.map(async item => {
        if (!item.verification_document_path) return item;
        const signed = await fetch(url.replace(/\\/$/, "") + "/storage/v1/object/sign/marketplace-verification/" + item.verification_document_path, { method: "POST", headers, body: JSON.stringify({ expiresIn: 600 }) });
        if (!signed.ok) { console.error("Could not create private document link:", signed.status); return item; }
        const signedData = await signed.json();
        const signedPath = signedData.signedURL || signedData.signedUrl;
        return signedPath ? { ...item, verification_document_url: signedPath.startsWith("http") ? signedPath : url.replace(/\\/$/, "") + (signedPath.startsWith("/") ? "" : "/") + signedPath } : item;
      }));
      return res.status(200).json({ submissions: enriched });
    }
    const body = req.body || {}, id = typeof body.id === "string" ? body.id : "", status = body.status;
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["approved", "rejected", "paused", "pending"].includes(status)) return res.status(400).json({ error: "Valid submission id and status are required." });
    const r = await fetch(base + "?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify({ status, reviewed_at: status === "pending" ? null : new Date().toISOString() }) });
    if (!r.ok) throw new Error("Database update failed: " + r.status);
    const rows = await r.json();
    if (!rows.length) return res.status(404).json({ error: "Submission not found." });
    return res.status(200).json({ submission: rows[0] });
  } catch (error) {
    console.error("Marketplace admin error:", error);
    return res.status(502).json({ error: "Marketplace admin request failed." });
  }
};