module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({ error: "Marketplace आवेदन सेवा अभी कॉन्फ़िगर नहीं है।" });
  }

  const body = req.body || {};
  if (typeof body.website === "string" && body.website.trim()) {
    return res.status(200).json({ ok: true, message: "आवेदन प्राप्त हुआ।" });
  }

  const sellerName = typeof body.seller_name === "string" ? body.seller_name.trim() : "";
  const sellerEmail = typeof body.seller_email === "string" ? body.seller_email.trim().toLowerCase() : "";
  const title = typeof body.product_title === "string" ? body.product_title.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const rawPrice = Number(body.price_inr);
  const rawCommission = Number(body.affiliate_commission_percent);
  const productUrl = typeof body.product_url === "string" ? body.product_url.trim() : "";

  if (sellerName.length < 2 || sellerName.length > 100) {
    return res.status(400).json({ error: "कृपया सही seller नाम भरें।" });
  }
  if (sellerEmail.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(sellerEmail)) {
    return res.status(400).json({ error: "कृपया सही ईमेल पता भरें।" });
  }
  if (title.length < 3 || title.length > 120 || category.length < 2 || category.length > 60) {
    return res.status(400).json({ error: "Product का नाम और category सही भरें।" });
  }
  if (description.length < 20 || description.length > 3000) {
    return res.status(400).json({ error: "Product का विवरण 20 से 3000 अक्षरों में लिखें।" });
  }
  if (!Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice > 10000000) {
    return res.status(400).json({ error: "कृपया सही कीमत INR में भरें।" });
  }
  if (!Number.isFinite(rawCommission) || rawCommission < 0 || rawCommission > 90) {
    return res.status(400).json({ error: "Affiliate commission 0% से 90% के बीच रखें। VideoSpark AI का 10% अलग रहेगा।" });
  }
  let safeProductUrl = null;
  if (productUrl) {
    try {
      const parsed = new URL(productUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Invalid URL");
      safeProductUrl = parsed.toString().slice(0, 1000);
    } catch {
      return res.status(400).json({ error: "Product URL सही http या https लिंक होना चाहिए।" });
    }
  }

  const commissionBps = Math.round(rawCommission * 100);
  const pricePaise = Math.round(rawPrice * 100);
  try {
    const response = await fetch(supabaseUrl.replace(/\\/$/, "") + "/rest/v1/marketplace_submissions", {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        seller_name: sellerName,
        seller_email: sellerEmail,
        product_title: title,
        category,
        description,
        product_url: safeProductUrl,
        price_paise: pricePaise,
        requested_affiliate_commission_bps: commissionBps,
        platform_fee_bps: 1000,
        status: "pending"
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error("Marketplace submission insert failed:", response.status, detail);
      return res.status(502).json({ error: "आवेदन सेव नहीं हो पाया। Database setup जाँचें और फिर कोशिश करें।" });
    }
    return res.status(201).json({
      ok: true,
      message: "Product आवेदन मिल गया है। जाँच और मंज़ूरी के बाद ही इसे बिक्री के लिए दिखाया जाएगा। अभी checkout या payout चालू नहीं है।"
    });
  } catch (error) {
    console.error("Marketplace submission error:", error);
    return res.status(500).json({ error: "अभी आवेदन भेजने में समस्या हुई।" });
  }
};
