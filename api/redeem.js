import { db, clean, email, fail } from './_db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'POST only');
  try {
    const code = clean(req.body?.code).toUpperCase();
    const [c] = await db(`coupons?code=eq.${encodeURIComponent(code)}&select=*`);
    if (!c || c.email !== email(req.body?.email)) return fail(res, 404, 'Code and email do not match.');
    if (c.status !== 'Redeemed' && c.expiry < new Date().toISOString().slice(0, 10)) return fail(res, 410, 'This code has expired.');
    await db(`coupons?code=eq.${encodeURIComponent(code)}`, { method: 'PATCH', body: { status: 'Redeemed' } });
    res.status(200).json(c);
  } catch (e) { console.error(e); fail(res, 500, 'Could not check the code.'); }
}
