import { randomInt } from 'crypto';
import { db, clean, email, fail } from './_db.js';
import { FEES } from './_fees.js';

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand = (n) => Array.from({ length: n }, () => CHARS[randomInt(CHARS.length)]).join('');

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'POST only');
  try {
    const { members = [], courseIds = [], orgName } = req.body || {};
    const ids = [...new Set(courseIds)];
    const list = members.map((m) => ({ name: clean(m.name), email: email(m.email), phone: clean(m.phone) }));
    if (list.length < 2 || list.length > 100 || list.some((m) => !m.name || !m.email.includes('@'))) return fail(res, 400, 'Enter 2 to 100 students with name and email.');
    if (new Set(list.map((m) => m.email)).size !== list.length) return fail(res, 400, 'Each student needs a different email.');
    if (!ids.length || ids.some((id) => !FEES[id])) return fail(res, 400, 'Invalid course.');
    const discount = ids.length >= 2 ? 40 : 35;
    const groupId = `GRP-${new Date().getFullYear()}-${rand(6)}`;
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const rows = await db('coupons', { method: 'POST', body: list.map((m) => ({
      code: `IL-GRP-${rand(6)}`, group_id: groupId, org_name: clean(orgName), student_name: m.name,
      email: m.email, phone: m.phone, course_ids: ids, discount_pct: discount, expiry
    })) });
    res.status(200).json({ groupId, discount, expiry, coupons: rows });
  } catch (e) { console.error(e); fail(res, 500, 'Could not create codes.'); }
}
