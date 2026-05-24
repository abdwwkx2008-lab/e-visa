const express = require('express');
const statusController = require('../controllers/status.controller');

const router = express.Router();

router.get('/:id/status', statusController.getStatus);

module.exports = router;
