const express = require('express');
const authController = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

function requireFields(fields) {
  return (req, res, next) => {
    const body = req.body || {};
    for (const key of fields) {
      const value = body[key];
      if (value === undefined || value === null || String(value).trim() === '') {
        return res.status(400).json({
          success: false,
          message: `Поле "${key}" обязательно для заполнения.`,
        });
      }
    }
    next();
  };
}

router.post('/register', requireFields(['full_name', 'email', 'password']), authController.register);
router.post('/login', requireFields(['email', 'password']), authController.login);
router.post('/logout', requireAuth, authController.logout);
router.get('/me', requireAuth, authController.getMe);
router.put('/profile', requireAuth, authController.updateProfile);

module.exports = router;
