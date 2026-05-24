const { supabaseAdmin } = require('../config/supabase');
const { validatePhoto } = require('../services/photo.service');
const { uploadFile, BUCKETS } = require('../services/storage.service');

const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const DOCUMENT_TYPES = new Set([
  'passport_photo',
  'passport_scan',
  'portrait_photo',
  'invitation_letter',
  'other',
]);

function jsonOk(res, data = {}, message = '', status = 200) {
  return res.status(status).json({ success: true, data, message });
}

function jsonErr(res, status, message, data = {}) {
  return res.status(status).json({ success: false, data, message });
}

function isUuid(id) {
  return (
    typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  );
}

async function ensureApplicationOwner(applicationId, userId) {
  const { data, error } = await supabaseAdmin
    .from('applications')
    .select('id')
    .eq('id', applicationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) return { ok: false, reason: 'db' };
  if (!data) return { ok: false, reason: 'notfound' };
  return { ok: true };
}

/**
 * POST /api/upload/document/:applicationId
 */
async function uploadDocument(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const { applicationId } = req.params;
  if (!isUuid(applicationId)) {
    return jsonErr(res, 400, 'Некорректный идентификатор заявки.');
  }

  const access = await ensureApplicationOwner(applicationId, req.user.id);
  if (!access.ok) {
    if (access.reason === 'notfound') {
      return jsonErr(res, 404, 'Заявка не найдена или доступ запрещён.');
    }
    return jsonErr(res, 500, 'Не удалось проверить заявку.');
  }

  if (!req.file || !req.file.buffer) {
    return jsonErr(res, 400, 'Файл не загружен. Прикрепите файл в поле «file».');
  }

  const document_type =
    req.body && req.body.document_type != null
      ? String(req.body.document_type).trim()
      : '';

  if (!DOCUMENT_TYPES.has(document_type)) {
    return jsonErr(res, 400, 'Укажите корректный тип документа (document_type).');
  }

  const mimeType = req.file.mimetype;
  let validationErrors = [];

  if (IMAGE_MIME.has(mimeType)) {
    const result = await validatePhoto(req.file.buffer, mimeType);
    if (!result.valid) {
      return jsonErr(res, 400, result.errors.join(' '), {
        errors: result.errors,
      });
    }
    validationErrors = [];
  }

  let publicUrl;
  try {
    publicUrl = await uploadFile(
      req.file.buffer,
      req.file.originalname || 'document',
      mimeType,
      BUCKETS.DOCUMENTS
    );
  } catch (e) {
    return jsonErr(res, 500, 'Не удалось сохранить файл в хранилище.');
  }

  const row = {
    application_id: applicationId,
    document_type,
    file_url: publicUrl,
    file_name: req.file.originalname || null,
    file_size: req.file.size,
    validation_status: 'passed',
    validation_errors: validationErrors.length ? validationErrors : null,
  };

  const { data: doc, error: insertError } = await supabaseAdmin
    .from('documents')
    .insert(row)
    .select()
    .single();

  if (insertError) {
    return jsonErr(res, 400, 'Не удалось сохранить запись о документе.');
  }

  return jsonOk(res, { document: doc }, 'Файл успешно загружен.', 201);
}

/**
 * POST /api/upload/validate-photo
 */
async function validatePhotoEndpoint(req, res) {
  if (!req.file || !req.file.buffer) {
    return jsonErr(res, 400, 'Файл не загружен. Прикрепите изображение в поле «file».');
  }

  const mimeType = req.file.mimetype;

  if (!IMAGE_MIME.has(mimeType)) {
    return jsonErr(res, 400, 'Для проверки загрузите изображение JPG, PNG или WebP.', {
      errors: ['Недопустимый тип файла для проверки фото.'],
    });
  }

  const result = await validatePhoto(req.file.buffer, mimeType);

  if (!result.valid) {
    return jsonErr(res, 400, result.errors.join(' '), {
      valid: false,
      errors: result.errors,
    });
  }

  return jsonOk(res, { valid: true, errors: [] }, 'Изображение прошло проверку.');
}

/**
 * GET /api/upload/:applicationId
 */
async function listDocuments(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const { applicationId } = req.params;
  if (!isUuid(applicationId)) {
    return jsonErr(res, 400, 'Некорректный идентификатор заявки.');
  }

  const access = await ensureApplicationOwner(applicationId, req.user.id);
  if (!access.ok) {
    if (access.reason === 'notfound') {
      return jsonErr(res, 404, 'Заявка не найдена или доступ запрещён.');
    }
    return jsonErr(res, 500, 'Не удалось проверить заявку.');
  }

  const { data, error } = await supabaseAdmin
    .from('documents')
    .select('*')
    .eq('application_id', applicationId)
    .order('uploaded_at', { ascending: true });

  if (error) {
    return jsonErr(res, 500, 'Не удалось загрузить список документов.');
  }

  return jsonOk(res, { documents: data || [] }, '');
}

module.exports = {
  uploadDocument,
  validatePhoto: validatePhotoEndpoint,
  listDocuments,
};
