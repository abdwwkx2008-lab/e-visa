const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { uploadSingle } = require('../middleware/upload.middleware');
const uploadController = require('../controllers/upload.controller');

const router = express.Router();

router.use(requireAuth);

router.post('/validate-photo', uploadSingle('file'), uploadController.validatePhoto);
router.post(
  '/document/:applicationId',
  uploadSingle('file'),
  uploadController.uploadDocument
);
router.get('/:applicationId', uploadController.listDocuments);

module.exports = router;
