/**
 * Допуск только для администраторов. Использовать после requireAuth.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.is_admin !== true) {
    return res.status(403).json({
      success: false,
      data: {},
      message: 'Доступ запрещён. Требуются права администратора.',
    });
  }
  next();
}

module.exports = { requireAdmin };
