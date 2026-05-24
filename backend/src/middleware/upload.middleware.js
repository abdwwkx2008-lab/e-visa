const multer = require('multer');

const MAX_BYTES = 10 * 1024 * 1024;

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES },
  fileFilter(req, file, cb) {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error('INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

function respondMulterError(err, res) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        data: {},
        message: 'Размер файла превышает 10 МБ.',
      });
    }
    return res.status(400).json({
      success: false,
      data: {},
      message: 'Ошибка загрузки файла.',
    });
  }
  if (err && err.message === 'INVALID_FILE_TYPE') {
    return res.status(400).json({
      success: false,
      data: {},
      message:
        'Недопустимый тип файла. Разрешены изображения JPG, PNG, WebP и файлы PDF.',
    });
  }
  return res.status(400).json({
    success: false,
    data: {},
    message: err?.message || 'Ошибка загрузки файла.',
  });
}

/**
 * Один файл в поле с именем fieldName (например «file»).
 */
function uploadSingle(fieldName) {
  return (req, res, next) => {
    upload.single(fieldName)(req, res, (err) => {
      if (err) {
        respondMulterError(err, res);
        return;
      }
      next();
    });
  };
}

module.exports = {
  upload,
  uploadSingle,
  MAX_BYTES,
  ALLOWED_MIME,
};
