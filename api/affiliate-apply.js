module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({ error: "Affiliate आवेदन सेवा अभी कॉन्फ़िगर नहीं है।" });
  }

  const body = req.body || {};
  // Honeypot field: bots that fill this field are silently rejected.
  if (typeof body.website === "string" && body.website.trim()) {
    return res.status(200).json({ ok: true, message: "आवेदन प्राप्त हुआ।" });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const platform = typeof body.promotion_platform === "string" ? body.promotion_platform.trim() : "";
  const audience = typeof body.audience_size === "string" ? body.audience_size.trim() : "";

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ error: "कृपया सही नाम भरें।" });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "कृपया सही ईमेल पता भरें।" });
  }
  if (platform.length > 300 || audience.length > 100) {
    return res.status(400).json({ error: "जानकारी बहुत लंबी है।" });
  }

  try {
    const response = await fetch(supabaseUrl.replace(/\/$/, "") + "/rest/v1/affiliate_applications", {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        name,
        email,
        country: "India",
        promotion_platform: platform || null,
        audience_size: audience || null,
        status: "pending"
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error("Affiliate application insert failed:", response.status, detail);
      return res.status(502).json({ error: "आवेदन सेव नहीं हो पाया। कृपया बाद में फिर कोशिश करें।" });
    }
    return res.status(201).json({
      ok: true,
      message: "आपका आवेदन मिल गया है। समीक्षा के बाद ईमेल से संपर्क किया जाएगा।"
    });
  } catch (error) {
    console.error("Affiliate application error:", error);
    return res.status(500).json({ error: "अभी आवेदन भेजने में समस्या हुई।" });
  }
};
