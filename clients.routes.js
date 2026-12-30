/* =========================================================
   مسار العملاء: كل عميل عنده ملف PDF + حالة متابعته
   ========================================================= */
const express = require('express');
const files = require('../services/files.service');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/clients?status=new|talked|done — قائمة العملاء (فلتر اختياري)
router.get('/', (req, res) => {
  res.json({ items: files.clients(req.user, req.query.status) });
});

module.exports = router;
