/* =========================================================
   صفحة الفريق: كل واحد سجّل كام ميتنج وقرر كام
   ========================================================= */
const express = require('express');
const meetings = require('../services/meetings.service');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  res.json({ members: meetings.teamStats(req.user) });
});

module.exports = router;
