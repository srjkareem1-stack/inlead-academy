import { clean, email, fail } from './_db.js';
import { amountDue, razorpay } from './_price.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return fail(res, 405, 'POST only');
    const b = req.body || {};
    const mail = email(b.email);
    const due = mail ? await amountDue(b.courses || [], b.couponCode, mail) : null;
    if (!due) return fail(res, 400, 'Invalid details.');
    const { ok, data } = await razorpay('orders', {
      amount: due * 100, currency: 'INR', receipt: `inl_${Date.now()}`,
      notes: { email: mail, name: clean(b.name).slice(0, 100), courses: b.courses.join(',').slice(0, 250) }
    });
    if (!ok) { console.error(data); return fail(res, 502, 'Could not start the payment. Try again.'); }
    res.status(200).json({ orderId: data.id, amount: data.amount, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (e) { console.error(e); fail(res, 500, 'Could not start the payment. Try again.'); }
}
