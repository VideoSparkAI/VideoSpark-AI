module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: "Marketplace catalog is not configured." });
  try {
    const endpoint = url.replace(/\/$/, "") + "/rest/v1/marketplace_submissions?select=id,product_title,category,description,product_url,price_paise,requested_affiliate_commission_bps,created_at&status=eq.approved&order=created_at.desc&limit=100";
    const r = await fetch(endpoint, { headers: { apikey: key, Authorization: "Bearer " + key } });
    if (!r.ok) { const detail = await r.text(); console.error("Marketplace catalog upstream error:", r.status, detail.slice(0, 500)); throw new Error("Database read failed: " + r.status); }
    return res.status(200).json({ products: await r.json() });
  } catch (error) {
    console.error("Marketplace catalog error:", error);
    return res.status(502).json({ error: "Marketplace catalog is temporarily unavailable." });
  }
};
