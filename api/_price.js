import { db, clean } from './_db.js';
import { FEES } from './_fees.js';

// Amount due in rupees, worked out on the server. Returns null for an invalid course list.
export async function amountDue(ids, couponCode, mail) {
  if (!ids.length || new Set(ids).size !== ids.length || ids.some((id) => !FEES[id])) return null;
  let discount = ids.length >= 2 ? 25 : 0;
  if (couponCode) {
    const [c] = await db(`coupons?code=eq.${encodeURIComponent(clean(couponCode))}&select=*`);
    if (c && c.email === mail && ids.every((id) => c.course_ids.includes(id))) discount = Math.max(discount, c.discount_pct);
  }
  return Math.round(ids.reduce((s, id) => s + FEES[id], 0) * (1 - discount / 100));
}

export const razorpay = async (path, body) => {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const r = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  return { ok: r.ok, data: await r.json() };
};
