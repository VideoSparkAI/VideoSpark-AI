const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  if (!keyId.startsWith("rzp_test_") || !keySecret) {
    return res.status(503).json({ verified: false, error: "Test mode keys configured नहीं हैं।" });
  }
  const body = req.body || {};
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body;
  if (![orderId, paymentId, signature].every(v => typeof v === "string" && v.length > 0)) {
    return res.status(400).json({ verified: false, error: "Payment verification details अधूरे हैं।" });
  }
  try {
    const expected = crypto.createHmac("sha256", keySecret).update(orderId + "|" + paymentId).digest("hex");
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signature, "hex");
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!valid) return res.status(400).json({ verified: false, error: "Payment signature सही नहीं है।" });
    // Test-only: no order state, customer balance, credits, or product access is stored or granted.
    return res.status(200).json({ verified: true, testMode: true, message: "Test signature verified; no service or credits granted." });
  } catch {
    return res.status(400).json({ verified: false, error: "Payment signature verify नहीं हो पाया।" });
  }
};
