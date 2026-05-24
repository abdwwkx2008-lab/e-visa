/** Request body validation — implementation in later stages */
function validateBody(schema) {
  return (req, res, next) => {
    void schema;
    next();
  };
}

module.exports = { validateBody };
