/* =========================================================
   الإشعارات: الجرس في التوب بار
   - GET  /api/notifications        القائمة (الأحدث الأول) + عدد اللي لسه مقروءش
   - GET  /api/notifications/count  العدد بس (خفيف، بيتنادى كل شوية)
   - POST /api/notifications/read   تعليم إشعارات معيّنة كمقروءة
   - POST /api/notifications/read-all  تعليم الكل كمقروء
   العدد بيتحسب من الداتابيز كل مرة، فمش بيفرق الجهاز اللي فاتح منه.
   ========================================================= */
const express = require('express');
const notifications = require('../services/notifications.service');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// القائمة الكاملة (٣٠ إشعار كحد أقصى، أو اللي المستخدم يطلبه)
router.get('/', (req, res) => {
  res.json(notifications.list(req.user, req.query.limit));
});

// العدد بس — ده اللي البادج بيقراه
router.get('/count', (req, res) => {
  res.json({ unread: notifications.unreadCount(req.user) });
});

// تعليم إشعار أو أكتر كمقروء
router.post('/read', (req, res) => {
  const ids = (req.body && req.body.ids) || [];
  res.json(notifications.markRead(req.user, ids));
});

// تعليم الكل كمقروء
router.post('/read-all', (req, res) => {
  res.json(notifications.markAllRead(req.user));
});

module.exports = router;
