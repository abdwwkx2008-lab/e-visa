const express = require('express');
const applicationController = require('../controllers/application.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(requireAuth);

router.post('/', applicationController.createApplication);
router.get('/', applicationController.getUserApplications);
router.get('/:id/status', applicationController.getApplicationStatus);
router.get('/:id', applicationController.getApplicationById);

module.exports = router;
