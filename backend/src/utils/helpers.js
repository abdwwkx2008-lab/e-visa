function stubResponse(resource) {
  return { ok: true, stub: true, message: `${resource} endpoint — implementation pending` };
}

module.exports = { stubResponse };
