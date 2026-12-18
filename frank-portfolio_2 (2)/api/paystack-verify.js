// Checks a Paystack payment on the server, then hands back a short-lived download link.
// Env vars (set in Vercel > Project > Settings > Environment Variables):
//   PAYSTACK_SECRET_KEY  sk_live_... (never put this in index.html)
//   DOWNLOAD_SIGNING_KEY any long random string
const crypto = require('crypto');

// What each product must cost (kobo) before we release it. Keep in step with MARKETPLACE in index.html.
const PRODUCTS = { 'studio-fields': { amount: 420000, currency: 'NGN' } };
const LINK_HOURS = 48;

function sign(ref, product, exp) {
  return crypto.createHmac('sha256', process.env.DOWNLOAD_SIGNING_KEY)
    .update(ref + '|' + product + '|' + exp).digest('hex');
}

module.exports = async (req, res) => {
  const ref = String((req.query && req.query.reference) || (req.body && req.body.reference) || '').trim();
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(ref)) return res.status(400).json({ error: 'Missing or bad payment reference.' });

  const r = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(ref), {
    headers: { Authorization: 'Bearer ' + process.env.PAYSTACK_SECRET_KEY }
  });
  const body = await r.json().catch(() => null);
  const tx = body && body.data;
  if (!r.ok || !tx || tx.status !== 'success') return res.status(402).json({ error: 'Payment not confirmed yet.' });

  const fields = (tx.metadata && tx.metadata.custom_fields) || [];
  const productId = (fields.find((f) => f.variable_name === 'product_id') || {}).value;
  const p = PRODUCTS[productId];
  if (!p || tx.currency !== p.currency || tx.amount < p.amount) return res.status(402).json({ error: 'Payment does not match this product.' });

  const exp = Math.floor(Date.now() / 1000) + LINK_HOURS * 3600;
  const url = '/api/download?ref=' + encodeURIComponent(ref) + '&product=' + productId + '&exp=' + exp + '&sig=' + sign(ref, productId, exp);
  res.status(200).json({ url, email: tx.customer && tx.customer.email });
};
module.exports.sign = sign;
