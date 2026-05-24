const { stubResponse } = require('../utils/helpers');

exports.getStatus = (req, res) =>
  res.json(stubResponse(`GET /api/applications/${req.params.id}/status`));
