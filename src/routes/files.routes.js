/* =========================================================
   مسارات الملفات: تنزيل وحذف
   الرفع مكانه في مسارات الميتنج (POST /api/meetings/:id/files)
   ========================================================= */
const express = require('express');
const files = require('../services/files.service');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/files/:id — تنزيل الملف (بعد فحص إن الميتنج بتاعك أو أنت أدمن)
router.get('/:id', (req, res, next) => {
  try {
    const file = files.forDownload(req.user, Number(req.params.id));
    res.download(file.abs, file.name, err => {
      if (err && !res.headersSent) next(err);
    });
  } catch (err) { next(err); }
});

// DELETE /api/files/:id — حذف الملف (اللي رفعه أو الأدمن)
router.delete('/:id', (req, res, next) => {
  try { res.json(files.removeFile(req.user, Number(req.params.id))); } catch (err) { next(err); }
});

module.exports = router;
