const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  if (!keyId.startsWith("rzp_test_") || !keySecret) {
    return res.status(503).json({ error: "Test mode keys configured नहीं हैं। Live keys से यह test endpoint नहीं चलेगा।" });
  }
  try {
    const receipt = "vsai_test_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    const auth = Buffer.from(keyId + ":" + keySecret).toString("base64");
    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: "Basic " + auth, "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 100, currency: "INR", receipt, notes: { purpose: "VideoSpark AI test only; no credits or service" } })
    });
    const data = await response.json();
    if (!response.ok) return res.status(502).json({ error: "Razorpay Test Order नहीं बना: " + (data.error?.description || "Provider error") });
    return res.status(200).json({ keyId, orderId: data.id, amount: data.amount, currency: data.currency });
  } catch (error) {
    return res.status(500).json({ error: "Test Order बनाने में समस्या हुई।" });
  }
};
