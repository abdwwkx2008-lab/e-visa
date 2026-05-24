const express = require('express');
const visaCategoriesController = require('../controllers/visa-categories.controller');

const router = express.Router();

router.get('/', visaCategoriesController.getAll);
router.get('/:id', visaCategoriesController.getById);

module.exports = router;
