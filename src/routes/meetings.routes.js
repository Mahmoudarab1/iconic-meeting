/* =========================================================
   مسارات الميتنجات: العرض، الإنشاء، القرارات، الإلغاء
   ========================================================= */
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const config = require('../config');
const meetings = require('../services/meetings.service');
const files = require('../services/files.service');
const validate = require('../utils/validate');
const { wrap } = require('../utils/http');
const { requireAuth, requirePermission } = require('../middleware/auth');
const { HttpError } = require('../utils/http');

const router = express.Router();

router.use(requireAuth);

/* ---------- استقبال ملف PDF ----------
   بنحفظ الملف على القرص باسم عشوائي (مش اسم المستخدم) عشان
   مفيش حد يقدر يخمّن مسار ملف حد تاني، والاسم الأصلي بيتحفظ في الداتابيز. */
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, config.uploadsDir),
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + '.pdf')
  }),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024 },   // الحد الأقصى للحجم
  fileFilter: (req, file, cb) => {
    const isPdf = file.mimetype === 'application/pdf' && /\.pdf$/i.test(file.originalname || '');
    if (!isPdf) return cb(new HttpError(422, 'الملفات المسموحة PDF بس'));
    cb(null, true);
  }
});

// بنلفّ multer عشان أخطاؤه تطلع رسالة عربية واضحة
function uploadPdf(req, res, next) {
  upload.single('file')(req, res, err => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new HttpError(422, 'الملف أكبر من ' + config.maxUploadMb + ' ميجا'));
    }
    next(err instanceof HttpError ? err : new HttpError(422, 'مش قادرين نرفع الملف، جرّب تاني'));
  });
}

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

// POST /api/meetings/:id/files — رفع PDF على الميتنج (صاحبه أو الأدمن)
router.post('/:id/files', requirePermission('file:upload'), uploadPdf, (req, res, next) => {
  try {
    const file = files.addFile(req.user, Number(req.params.id), req.file);
    res.status(201).json({ file });
  } catch (err) {
    // لو الصلاحية رفضت، نشيل الملف اللي اتحفظ على القرص
    if (req.file && req.file.filename) {
      try { require('fs').unlinkSync(require('path').join(config.uploadsDir, req.file.filename)); } catch (e) {}
    }
    next(err);
  }
});

// PATCH /api/meetings/:id/followup — حالة متابعة العميل (لسه / اتكلمت / خلص)
router.patch('/:id/followup', requirePermission('client:followup'), (req, res, next) => {
  try {
    res.json(files.setFollowup(req.user, Number(req.params.id), (req.body || {}).status));
  } catch (err) { next(err); }
});

// PATCH /api/meetings/:id — تعديل الميتنج (اللي سجّله أو الأدمن، ولسه «جديد»)
router.patch('/:id', (req, res, next) => {
  try {
    const data = validate.newMeeting(req.body || {});
    res.json({ meeting: meetings.updateMeeting(req.user, Number(req.params.id), data) });
  } catch (err) { next(err); }
});

// PATCH /api/meetings/:id/brief — بريف العميل (السيلز المسؤول أو الأدمن)
router.patch('/:id/brief', requirePermission('meeting:brief'), (req, res, next) => {
  try {
    const body = req.body || {};
    const meeting = meetings.saveBrief(req.user, Number(req.params.id), body.text, body.kind);
    res.json({ meeting });
  } catch (err) { next(err); }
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
