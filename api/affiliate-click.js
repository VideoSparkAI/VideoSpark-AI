const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).send("Method not allowed");
  }

  const code = typeof req.query.code === "string" ? req.query.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
    return res.redirect(302, "/");
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return res.redirect(302, "/");

  try {
    const base = supabaseUrl.replace(/\/$/, "");
    const lookup = await fetch(
      base + "/rest/v1/affiliates?select=id,referral_code&referral_code=eq." +
      encodeURIComponent(code) + "&status=eq.active&limit=1",
      { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } }
    );
    if (!lookup.ok) return res.redirect(302, "/");
    const rows = await lookup.json();
    if (!Array.isArray(rows) || !rows.length) return res.redirect(302, "/");

    const visitorCookie = (req.headers.cookie || "").split(";").map(v => v.trim())
      .find(v => v.startsWith("vsai_visitor="));
    const visitorId = visitorCookie ? visitorCookie.slice("vsai_visitor=".length) : crypto.randomUUID();
    const safeVisitorId = /^[0-9a-f-]{36}$/i.test(visitorId) ? visitorId : crypto.randomUUID();

    const forwarded = (req.headers["x-forwarded-uri"] || "/").toString();
    const landingPath = forwarded.startsWith("/") && !forwarded.startsWith("//") ? forwarded.slice(0, 300) : "/";
    await fetch(base + "/rest/v1/affiliate_clicks", {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        affiliate_id: rows[0].id,
        referral_code: code,
        anonymous_visitor_id: safeVisitorId,
        landing_path: landingPath
      })
    });

    res.setHeader("Set-Cookie", [
      "vsai_ref=" + encodeURIComponent(code) + "; Max-Age=2592000; Path=/; HttpOnly; Secure; SameSite=Lax",
      "vsai_visitor=" + safeVisitorId + "; Max-Age=2592000; Path=/; HttpOnly; Secure; SameSite=Lax"
    ]);
    return res.redirect(302, "/");
  } catch (error) {
    console.error("Affiliate click tracking error:", error);
    return res.redirect(302, "/");
  }
};
