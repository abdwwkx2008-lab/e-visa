const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireAdmin } = require('../middleware/admin.middleware');
const { uploadSingle } = require('../middleware/upload.middleware');
const adminController = require('../controllers/admin.controller');

const router = express.Router();

router.use(requireAuth);
router.use(requireAdmin);

router.get('/stats', adminController.getStats);
router.get('/clients', adminController.getAllClients);
router.get('/test/telegram', adminController.testTelegram);

router.get('/applications', adminController.getAllApplications);
router.put('/applications/:id/status', adminController.updateApplicationStatus);
router.post(
  '/applications/:id/visa',
  uploadSingle('file'),
  adminController.uploadVisaPdf
);
router.get('/applications/:id', adminController.getApplicationDetail);

module.exports = router;
