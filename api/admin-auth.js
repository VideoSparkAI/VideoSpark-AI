const ALLOWED_EMAIL = (process.env.MARKETPLACE_ADMIN_EMAIL || "videosparkai.support@gmail.com").trim().toLowerCase();
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return res.status(503).json({ error: "Supabase Auth is not configured on the server." });
  const body = req.body || {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email !== ALLOWED_EMAIL) return res.status(403).json({ error: "यह ईमेल Admin login के लिए अधिकृत नहीं है।" });
  const base = supabaseUrl.replace(/\/$/, "");
  const headers = { apikey: serviceKey, "Content-Type": "application/json" };
  try {
    if (req.query.action === "send") {
      const r = await fetch(base + "/auth/v1/otp", { method: "POST", headers, body: JSON.stringify({ email, create_user: true }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { console.error("Admin OTP send failed:", r.status, data.msg || data.message || data.error); return res.status(502).json({ error: "Login code नहीं भेजा जा सका। Supabase Auth email provider और SMTP configuration जाँचें।" }); }
      return res.status(200).json({ ok: true });
    }
    if (req.query.action === "verify") {
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (!/^\d{6,8}$/.test(token)) return res.status(400).json({ error: "Valid OTP code required." });
      const r = await fetch(base + "/auth/v1/verify", { method: "POST", headers, body: JSON.stringify({ email, token, type: "email" }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.access_token || !data.user || String(data.user.email || "").toLowerCase() !== ALLOWED_EMAIL) {
        return res.status(401).json({ error: "OTP गलत या expire हो गया है। नया code मँगाएँ।" });
      }
      return res.status(200).json({ access_token: data.access_token, refresh_token: data.refresh_token, token_type: data.token_type, expires_in: data.expires_in });
    }
    return res.status(400).json({ error: "Unknown authentication action." });
  } catch (error) {
    console.error("Admin auth error:", error);
    return res.status(502).json({ error: "Admin authentication service unavailable." });
  }
};