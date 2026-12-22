/* =========================================================
   مسارات الميتنجات: العرض، الإنشاء، القرارات، الإلغاء
   ========================================================= */
const express = require('express');
const meetings = require('../services/meetings.service');
const validate = require('../utils/validate');
const { wrap } = require('../utils/http');
const { requireAuth, requirePermission } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/meetings — الميتنجات اللي المستخدم مسموح له يشوفها
router.get('/', (req, res) => {
  res.json({ items: meetings.listFor(req.user) });
});

// GET /api/meetings/sales-reps — السيلز اللي يقدروا ياخدوا الميتنج (لفورم «ميتنج جديد»)
// لازم يكون قبل /:id عشان مايتقريش كـ id
router.get('/sales-reps', requirePermission('meeting:create'), (req, res) => {
  res.json({ reps: meetings.salesReps() });
});

// GET /api/meetings/:id — ميتنج واحد + سجل تغييراته
router.get('/:id', (req, res) => {
  res.json(meetings.getById(req.user, Number(req.params.id)));
});

// POST /api/meetings — ميتنج جديد (تيلي سيلز أو أدمن)
router.post('/', requirePermission('meeting:create'), wrap(async (req, res) => {
  const data = validate.newMeeting(req.body || {});
  const meeting = meetings.create(req.user, data);
  res.status(201).json({ meeting });
}));

// POST /api/meetings/:id/accept — قبول (سيلز)
router.post('/:id/accept', requirePermission('meeting:decide'), (req, res) => {
  const meeting = meetings.acceptMeeting(req.user, Number(req.params.id));
  res.json({ meeting });
});

// POST /api/meetings/:id/reject — رفض بسبب (سيلز)
router.post('/:id/reject', requirePermission('meeting:decide'), (req, res) => {
  const reason = validate.rejection(req.body || {});
  const meeting = meetings.rejectMeeting(req.user, Number(req.params.id), reason);
  res.json({ meeting });
});

// POST /api/meetings/:id/done — تم التنفيذ (سيلز)
router.post('/:id/done', requirePermission('meeting:done'), (req, res) => {
  const meeting = meetings.markDone(req.user, Number(req.params.id));
  res.json({ meeting });
});

// POST /api/meetings/:id/cancel — إلغاء ميتنج لسه ماتقررش (صاحبه التيلي سيلز)
router.post('/:id/cancel', requirePermission('meeting:cancel'), (req, res) => {
  const meeting = meetings.cancelMeeting(req.user, Number(req.params.id));
  res.json({ meeting });
});

// DELETE /api/meetings/:id — حذف ميتنج (الأدمن بس، ومفيش حد تاني خالص)
router.delete('/:id', requirePermission('meeting:delete'), (req, res) => {
  res.json(meetings.deleteMeeting(req.user, Number(req.params.id)));
});

// PATCH /api/meetings/:id/sales-rep — الأدمن بيصحّح السيلز المسؤول (أو يلغيه)
router.patch('/:id/sales-rep', requirePermission('meeting:assign'), (req, res) => {
  const raw = (req.body || {}).salesRepId;
  const salesRepId = raw === null || raw === '' ? null : Number(raw);
  const meeting = meetings.setSalesRep(req.user, Number(req.params.id), salesRepId);
  res.json({ meeting });
});

module.exports = router;
