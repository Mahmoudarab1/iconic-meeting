/* =========================================================
   شاشة الإدارة (أدمن بس): قائمة الفريق المتوقع، طلبات الانضمام،
   الموافقة والرفض، الأدوار، الإيقاف
   ========================================================= */
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const config = require('../config');
const users = require('../services/users.service');
const { HttpError } = require('../utils/http');
const validate = require('../utils/validate');
const { requireAuth, requirePermission } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requirePermission('user:manage'));

/* ---------- رفع صورة المستخدم ----------
   صور بس (jpg / png / webp) وبحد أقصى ٥ ميجا. الاسم على القرص عشوائي. */
const IMAGE_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const uploadPhoto = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, config.uploadsDir),
    filename: (req, file, cb) => cb(null, 'avatar-' + crypto.randomUUID() + (IMAGE_TYPES[file.mimetype] || '.jpg'))
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!IMAGE_TYPES[file.mimetype]) return cb(new HttpError(422, 'الصورة لازم تكون JPG أو PNG أو WEBP'));
    cb(null, true);
  }
});

function photoMiddleware(req, res, next) {
  uploadPhoto.single('photo')(req, res, err => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(new HttpError(422, 'الصورة أكبر من ٥ ميجا'));
    next(err instanceof HttpError ? err : new HttpError(422, 'مش قادرين نرفع الصورة'));
  });
}

// POST /api/users/:id/photo — صورة المستخدم (أدمن)
router.post('/:id/photo', photoMiddleware, (req, res, next) => {
  try {
    if (!req.file) return next(new HttpError(422, 'اختار صورة الأول'));
    const id = Number(req.params.id);

    // نشيل الصورة القديمة من القرص بعد ما نحفظ الجديدة
    const old = users.photoFile(id);
    const user = users.setPhoto(id, req.file.filename);
    if (old && old.name !== req.file.filename) {
      try { fs.unlinkSync(path.join(config.uploadsDir, old.name)); } catch (e) { /* مش مشكلة */ }
    }
    res.json({ user });
  } catch (err) { next(err); }
});

// GET /api/users — كل المستخدمين + قائمة الفريق المتوقع
router.get('/', (req, res) => {
  res.json({
    users: users.listUsers(),
    roster: users.listRoster()
  });
});

// POST /api/users — إضافة اسم لقائمة الفريق المتوقع (من غير إيميل)
router.post('/', (req, res) => {
  const data = validate.rosterEntry(req.body || {});
  res.status(201).json({ user: users.addRoster(data.name, data.role) });
});

// POST /api/users/:id/approve — الموافقة على طلب انضمام
// لو اتبعت rosterId في الجسم، الحساب بيتربط بالاسم ده في القائمة المتوقعة
router.post('/:id/approve', (req, res) => {
  const rosterId = (req.body || {}).rosterId ? Number(req.body.rosterId) : null;
  res.json({ user: users.approve(Number(req.params.id), req.user.id, rosterId) });
});

// POST /api/users/:id/reject — رفض طلب انضمام
router.post('/:id/reject', (req, res) => {
  res.json({ user: users.reject(Number(req.params.id), req.user.id) });
});

// POST /api/users/:id/release — فك ربط اسم بحساب جوجل (لو اتربط غلط)
router.post('/:id/release', (req, res) => {
  res.json({ user: users.releaseClaim(Number(req.params.id)) });
});

// PATCH /api/users/:id — تعديل الاسم أو الدور أو الإيقاف
router.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const changes = validate.userUpdate(req.body || {});
  res.json({ user: users.updateUser(id, changes, req.user.id) });
});

// DELETE /api/users/:id — مسح اسم من القائمة المتوقعة (لسه مسجّلش دخول)
router.delete('/:id', (req, res) => {
  users.removeRoster(Number(req.params.id));
  res.json({ ok: true });
});

module.exports = router;
