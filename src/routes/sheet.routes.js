/* =========================================================
   الشيت: كشف العملاء اللي اتقبلوا
   - GET /api/sheet             الصفحة من الشيت (فلاتر: شهر / بحث / ترقيم)
   - GET /api/sheet/export.csv  تصدير نفس الفلتر كـ CSV يفتح في إكسل
   ========================================================= */
const express = require('express');
const sheet = require('../services/sheet.service');
const { toCsv, stamp } = require('../utils/csv');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

function readFilters(req) {
  return {
    month: req.query.month || 'all',
    q: String(req.query.q || '').trim(),
    page: req.query.page,
    pageSize: req.query.pageSize
  };
}

// GET /api/sheet
router.get('/', (req, res) => {
  res.json(sheet.list(req.user, readFilters(req)));
});

// GET /api/sheet/export.csv
router.get('/export.csv', (req, res) => {
  const rows = sheet.allRows(req.user, readFilters(req));

  const labels = { new: 'لسه', talked: 'اتكلمت', done: 'خلص' };

  const csv = toCsv(
    ['تاريخ القبول', 'تاريخ الميتنج', 'الوقت', 'العميل', 'الموبايل', 'الشركة',
      'السيلز المسؤول', 'سجّله', 'قبله', 'حالة الميتنج', 'بريف السيلز', 'بريف التيلي سيلز', 'المتابعة', 'ملفات'],
    rows.map(r => [
      stamp(r.approvedAt),
      r.date,
      r.time,
      r.client,
      r.phone,
      r.company,
      r.salesRep,
      r.loggedBy,
      r.approvedBy,
      r.status === 'done' ? 'تم' : 'مقبول',
      r.brief.sales,
      r.brief.telesales,
      labels[r.followup] || r.followup,
      r.files
    ])
  );

  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="iconic-approved-clients-' + today + '.csv"');
  res.send(csv);
});

module.exports = router;
