// Checks the signed link, then redirects to the file in a PRIVATE GitHub release.
// Env vars: DOWNLOAD_SIGNING_KEY (same as verify), GITHUB_TOKEN (fine-grained, read-only "Contents" on the private repo),
//           STUDIO_FIELDS_ASSET_API_URL  e.g. https://api.github.com/repos/frank4041/studio-fields-releases/releases/assets/123456
const crypto = require('crypto');
const ASSETS = { 'studio-fields': 'STUDIO_FIELDS_ASSET_API_URL' };

module.exports = async (req, res) => {
  const { ref = '', product = '', exp = '', sig = '' } = req.query || {};
  const want = crypto.createHmac('sha256', process.env.DOWNLOAD_SIGNING_KEY).update(ref + '|' + product + '|' + exp).digest('hex');
  const ok = sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want));
  if (!ok) return res.status(403).send('This download link is not valid.');
  if (Number(exp) < Date.now() / 1000) return res.status(410).send('This download link has expired. Use the link in your email or contact us with your payment reference.');

  const assetUrl = process.env[ASSETS[product]];
  if (!assetUrl) return res.status(500).send('Download not configured.');
  const r = await fetch(assetUrl, {
    redirect: 'manual',
    headers: { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, Accept: 'application/octet-stream', 'User-Agent': 'site-download' }
  });
  const loc = r.headers.get('location');
  if (!loc) return res.status(502).send('Could not fetch the file. Please try again in a minute.');
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, loc); // GitHub's own short-lived link to the file
};
