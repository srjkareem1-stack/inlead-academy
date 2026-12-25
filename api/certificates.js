import { randomInt } from 'crypto';
import { db, clean, email, fail } from './_db.js';
import { FEES } from './_fees.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const id = clean(req.query.id).toUpperCase();
      const [c] = await db(`certificates?cert_id=eq.${encodeURIComponent(id)}&select=cert_id,name,course_title,score`);
      return c ? res.status(200).json(c) : fail(res, 404, 'Not found');
    }
    if (req.method !== 'POST') return fail(res, 405, 'GET or POST only');
    const b = req.body || {};
    const pid = clean(b.paymentId), mail = email(b.email), courses = b.courses || [];
    if (!/^pay_[A-Za-z0-9]{10,18}$/.test(pid) || !mail || !clean(b.name)) return fail(res, 400, 'Missing details.');
    const ids = [...new Set(courses.map((c) => c.id))];
    if (!ids.length || ids.length !== courses.length || ids.some((id) => !FEES[id])) return fail(res, 400, 'Invalid course.');
    if (courses.some((c) => !(c.score >= 70 && c.score <= 100))) return fail(res, 400, 'All quizzes must be passed.');

    // price is worked out here, not trusted from the browser
    let discount = ids.length >= 2 ? 25 : 0;
    if (b.couponCode) {
      const [c] = await db(`coupons?code=eq.${encodeURIComponent(clean(b.couponCode))}&select=*`);
      if (c && c.email === mail && ids.every((id) => c.course_ids.includes(id))) discount = Math.max(discount, c.discount_pct);
    }
    const due = Math.round(ids.reduce((s, id) => s + FEES[id], 0) * (1 - discount / 100));

    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const r = await fetch(`https://api.razorpay.com/v1/payments/${pid}`, { headers: { Authorization: `Basic ${auth}` } });
    const p = await r.json();
    if (!r.ok || p.status !== 'captured' || p.amount < due * 100) return fail(res, 402, `No completed payment of ₹${due} found for this ID.`);

    const [used] = await db(`payments?payment_id=eq.${pid}&select=email`);
    if (used && used.email !== mail) return fail(res, 409, 'This Payment ID is already used.');
    if (!used) await db('payments', { method: 'POST', body: { payment_id: pid, email: mail, amount: p.amount / 100 } });

    let rows = await db(`certificates?payment_id=eq.${pid}&select=*`);
    if (!rows.length) {
      rows = await db('certificates', { method: 'POST', body: courses.map((c) => ({
        cert_id: `CERT-INL-${new Date().getFullYear()}-${randomInt(100000, 999999)}`, payment_id: pid,
        course_id: c.id, course_title: clean(c.title), name: clean(b.name), email: mail, phone: clean(b.phone), score: Math.round(c.score)
      })) });
    }
    if (ids.some((id) => !rows.find((x) => x.course_id === id))) return fail(res, 409, 'This Payment ID was used for other courses.');
    res.status(200).json({ certificates: rows, amountPaid: p.amount / 100 });
  } catch (e) { console.error(e); fail(res, 500, 'Could not save certificate. Try again; you will not be charged twice.'); }
}
