module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: "User directory is not configured." });
  const token = (req.headers.authorization || "").replace(/^Bearer\\s+/i, "").trim();
  if (!token) return res.status(401).json({ error: "Admin login required." });
  const base = url.replace(/\\/$/, "");
  try {
    const auth = await fetch(base + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + token } });
    if (!auth.ok) return res.status(401).json({ error: "Admin session invalid or expired." });
    const current = await auth.json();
    const allowed = (process.env.MARKETPLACE_ADMIN_EMAIL || "videosparkai.support@gmail.com").trim().toLowerCase();
    if (String(current.email || "").trim().toLowerCase() !== allowed) return res.status(403).json({ error: "Admin access denied." });
    const r = await fetch(base + "/auth/v1/admin/users?page=1&per_page=100", { headers: { apikey: key, Authorization: "Bearer " + key } });
    if (!r.ok) { const detail = await r.text(); console.error("Auth user listing failed:", r.status, detail.slice(0, 400)); return res.status(502).json({ error: "User directory could not be loaded." }); }
    const data = await r.json();
    const users = (data.users || []).map(u => ({ id:u.id, email:u.email || null, phone:u.phone || null, created_at:u.created_at || null, last_sign_in_at:u.last_sign_in_at || null, email_confirmed_at:u.email_confirmed_at || null, banned_until:u.banned_until || null, role:u.role || null }));
    return res.status(200).json({ users, page:1, per_page:100, total_returned:users.length });
  } catch (error) {
    console.error("Admin users error:", error);
    return res.status(502).json({ error: "User directory request failed." });
  }
};