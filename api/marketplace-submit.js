const crypto = require("crypto");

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
  const documentBase64 = typeof body.verification_document_base64 === "string" ? body.verification_document_base64 : "";
  const documentMime = typeof body.verification_document_mime === "string" ? body.verification_document_mime : "";

  if (sellerName.length < 2 || sellerName.length > 100) {
    return res.status(400).json({ error: "कृपया सही seller नाम भरें।" });
  }
  if (sellerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sellerEmail)) {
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
  if (!["image/jpeg", "image/png", "image/webp"].includes(documentMime) || !documentBase64 || documentBase64.length > 4 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(documentBase64)) return res.status(400).json({ error: "कृपया JPG, PNG या WEBP verification फोटो (अधिकतम 3 MB) अपलोड करें।" });
  const documentBuffer = Buffer.from(documentBase64, "base64");
  if (!documentBuffer.length || documentBuffer.length > 3 * 1024 * 1024) return res.status(400).json({ error: "Verification फोटो अधिकतम 3 MB की हो सकती है।" });
  const signatures = { "image/jpeg": [0xff,0xd8,0xff], "image/png": [0x89,0x50,0x4e,0x47], "image/webp": [0x52,0x49,0x46,0x46] };
  if (!signatures[documentMime].every((byte,index)=>documentBuffer[index]===byte) || (documentMime==="image/webp" && documentBuffer.toString("ascii",8,12)!=="WEBP")) return res.status(400).json({ error: "फोटो का file format सही नहीं है।" });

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
  const supabaseBase = supabaseUrl.replace(/\/$/, "");
  const documentPath = crypto.randomUUID() + (documentMime === "image/jpeg" ? ".jpg" : documentMime === "image/png" ? ".png" : ".webp");
  let uploaded = false;
  try {
    const storageResponse = await fetch(supabaseBase + "/storage/v1/object/marketplace-verification/" + documentPath, {
      method: "POST", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": documentMime, "x-upsert": "false" }, body: documentBuffer
    });
    if (!storageResponse.ok) { console.error("Marketplace verification upload failed:", storageResponse.status, await storageResponse.text()); return res.status(502).json({ error: "Verification फोटो सुरक्षित नहीं हो सकी। Storage bucket setup जाँचें।" }); }
    uploaded = true;
    const response = await fetch(supabaseBase + "/rest/v1/marketplace_submissions", {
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
        verification_document_path: documentPath,
        price_paise: pricePaise,
        requested_affiliate_commission_bps: commissionBps,
        platform_fee_bps: 1000,
        status: "pending"
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error("Marketplace submission insert failed:", response.status, detail);
      if (uploaded) await fetch(supabaseBase + "/storage/v1/object/marketplace-verification/" + documentPath, { method: "DELETE", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } });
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
