/* =========================================================
   شاشة الإدارة (أدمن بس): قائمة الفريق المتوقع، طلبات الانضمام،
   الموافقة والرفض، الأدوار، الإيقاف
   ========================================================= */
const express = require('express');
const users = require('../services/users.service');
const validate = require('../utils/validate');
const { requireAuth, requirePermission } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requirePermission('user:manage'));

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
