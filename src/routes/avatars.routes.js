/* =========================================================
   صورة المستخدم: بتتعرض لكل الفريق (الأفاتار في الكروت والسجل)
   الرفع نفسه في مسارات المستخدمين (أدمن بس)
   ========================================================= */
const express = require('express');
const path = require('path');
const fs = require('fs');
const config = require('../config');
const users = require('../services/users.service');
const { HttpError } = require('../utils/http');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/users/:id/photo — صورة المستخدم
router.get('/:id/photo', requireAuth, (req, res, next) => {
  const file = users.photoFile(Number(req.params.id));
  if (!file) return next(new HttpError(404, 'مفيش صورة للمستخدم ده'));

  const abs = path.join(config.uploadsDir, file.name);
  if (!fs.existsSync(abs)) return next(new HttpError(404, 'ملف الصورة مش موجود'));

  // كاش قصير في المتصفح عشان الصورة متتحملش مع كل كارت
  res.setHeader('Cache-Control', 'private, max-age=120');
  res.sendFile(abs);
});

module.exports = router;
