/* =========================================================
   السجل: كل الميتنجات مع فلاتر (الحالة / الشهر / عضو الفريق / بحث)
   + ترقيم + تصدير CSV
   ========================================================= */
const express = require('express');
const meetings = require('../services/meetings.service');
const users = require('../services/users.service');
const { toCsv, stamp } = require('../utils/csv');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// بنجمع الفلاتر من الرابط
function readFilters(req) {
  return {
    status: req.query.status || 'all',
    month: req.query.month || 'all',
    member: req.query.member || 'all',
    q: String(req.query.q || '').trim(),
    page: req.query.page,
    pageSize: req.query.pageSize
  };
}

// GET /api/log — صفحة من السجل + العدادات + الشهور + أعضاء الفريق
router.get('/', (req, res) => {
  const result = meetings.logQuery(req.user, readFilters(req));
  result.members = users.listApproved().map(u => ({ id: u.id, name: u.name, role: u.role }));
  res.json(result);
});

// GET /api/log/export.csv — تصدير نفس الفلتر كـ CSV
router.get('/export.csv', (req, res) => {
  const rows = meetings.logAll(req.user, readFilters(req));

  const labels = {
    new: 'جديد', accepted: 'مقبول', rejected: 'مرفوض', done: 'تم', cancelled: 'ملغي'
  };

  const csv = toCsv(
    ['الشركة', 'العميل', 'الموبايل', 'التاريخ', 'الوقت', 'الحالة', 'سجّله', 'وقت التسجيل',
      'السيلز المسؤول', 'قرار السيلز', 'وقت القرار', 'ملاحظة', 'سبب الرفض'],
    rows.map(m => [
      m.company,
      m.client,
      m.phone,
      m.date,
      m.time,
      labels[m.status] || m.status,
      m.createdBy.name,
      stamp(m.createdAt),
      m.salesRep ? m.salesRep.name : '',
      m.decidedBy ? m.decidedBy.name : '',
      stamp(m.decidedAt),
      m.note,
      m.rejectReason ? [m.rejectReason.chip, m.rejectReason.text].filter(Boolean).join(' - ') : ''
    ])
  );

  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="iconic-log-' + today + '.csv"');
  res.send(csv);
});

module.exports = router;
