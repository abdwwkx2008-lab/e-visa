const { supabaseAdmin } = require('../config/supabase');
const { notifyNewApplication } = require('../services/telegram.service');

function jsonOk(res, data = {}, message = '', status = 200) {
  return res.status(status).json({ success: true, data, message });
}

function jsonErr(res, status, message, data = {}) {
  return res.status(status).json({ success: false, data, message });
}

const ALLOWED_STATUSES = new Set([
  'submitted',
  'documents_review',
  'sent_to_bishkek',
  'visa_processing',
  'visa_ready',
]);

function isUuid(id) {
  return (
    typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  );
}

/**
 * POST /api/applications
 */
async function createApplication(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'База данных временно недоступна.');
  }

  const b = req.body || {};
  const userId = req.user.id;

  const visa_category_id = b.visa_category_id;
  const full_name = b.full_name != null ? String(b.full_name).trim() : '';
  const date_of_birth = b.date_of_birth;
  const passport_number = b.passport_number != null ? String(b.passport_number).trim() : '';
  const passport_expiry = b.passport_expiry;
  const nationality = b.nationality != null ? String(b.nationality).trim() : '';
  const phone = b.phone != null ? String(b.phone).trim() : '';
  const email = b.email != null ? String(b.email).trim().toLowerCase() : '';

  if (visa_category_id == null || visa_category_id === '') {
    return jsonErr(res, 400, 'Укажите категорию визы (visa_category_id).');
  }
  const catId = parseInt(visa_category_id, 10);
  if (Number.isNaN(catId) || catId < 1) {
    return jsonErr(res, 400, 'Некорректная категория визы.');
  }

  if (!full_name) return jsonErr(res, 400, 'Укажите ФИО.');
  if (!date_of_birth) return jsonErr(res, 400, 'Укажите дату рождения.');
  if (!passport_number) return jsonErr(res, 400, 'Укажите номер паспорта.');
  if (!passport_expiry) return jsonErr(res, 400, 'Укажите срок действия паспорта.');
  if (!nationality) return jsonErr(res, 400, 'Укажите гражданство.');
  if (!phone) return jsonErr(res, 400, 'Укажите телефон.');
  if (!email) return jsonErr(res, 400, 'Укажите email.');

  let status = b.status != null ? String(b.status).trim() : 'submitted';
  if (!ALLOWED_STATUSES.has(status)) {
    status = 'submitted';
  }

  const row = {
    user_id: userId,
    visa_category_id: catId,
    status,
    full_name,
    date_of_birth,
    passport_number,
    passport_expiry,
    nationality,
    phone,
    email,
    purpose_of_visit:
      b.purpose_of_visit != null && String(b.purpose_of_visit).trim() !== ''
        ? String(b.purpose_of_visit).trim()
        : null,
    entry_date: b.entry_date || null,
    exit_date: b.exit_date || null,
    additional_info:
      b.additional_info != null && String(b.additional_info).trim() !== ''
        ? String(b.additional_info).trim()
        : null,
  };

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('applications')
    .insert(row)
    .select()
    .single();

  if (insertError) {
    if (insertError.code === '23503') {
      return jsonErr(res, 400, 'Указанная категория визы не найдена.');
    }
    return jsonErr(res, 400, 'Не удалось создать заявку. Проверьте данные.');
  }

  const { data: category } = await supabaseAdmin
    .from('visa_categories')
    .select('name, name_ru')
    .eq('id', catId)
    .maybeSingle();

  const { count: documents_count, error: countError } = await supabaseAdmin
    .from('documents')
    .select('*', { count: 'exact', head: true })
    .eq('application_id', inserted.id);

  const payloadForTelegram = {
    ...inserted,
    visa_category_name: category?.name,
    visa_category_name_ru: category?.name_ru,
    documents_count: countError ? 0 : documents_count ?? 0,
  };

  const telegramUser = {
    full_name: req.user.full_name,
    email: req.user.email,
    phone: req.user.phone,
  };

  try {
    await notifyNewApplication(payloadForTelegram, telegramUser);
  } catch (e) {
    console.error('[notifyNewApplication]', e.message);
  }

  return jsonOk(res, { application: inserted }, 'Заявка успешно создана.', 201);
}

/**
 * GET /api/applications
 */
async function getUserApplications(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'База данных временно недоступна.');
  }

  const { data, error } = await supabaseAdmin
    .from('applications')
    .select('*')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    return jsonErr(res, 500, 'Не удалось загрузить заявки.');
  }

  return jsonOk(res, { applications: data || [] }, '');
}

/**
 * GET /api/applications/:id
 */
async function getApplicationById(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'База данных временно недоступна.');
  }

  const { id } = req.params;
  if (!isUuid(id)) {
    return jsonErr(res, 400, 'Некорректный идентификатор заявки.');
  }

  const { data: application, error: appError } = await supabaseAdmin
    .from('applications')
    .select('*')
    .eq('id', id)
    .eq('user_id', req.user.id)
    .maybeSingle();

  if (appError) {
    return jsonErr(res, 500, 'Не удалось загрузить заявку.');
  }
  if (!application) {
    return jsonErr(res, 404, 'Заявка не найдена или доступ запрещён.');
  }

  const [{ data: documents, error: docErr }, { data: history, error: histErr }] =
    await Promise.all([
      supabaseAdmin
        .from('documents')
        .select('*')
        .eq('application_id', id)
        .order('uploaded_at', { ascending: true }),
      supabaseAdmin
        .from('status_history')
        .select('*')
        .eq('application_id', id)
        .order('changed_at', { ascending: true }),
    ]);

  if (docErr || histErr) {
    return jsonErr(res, 500, 'Не удалось загрузить связанные данные.');
  }

  return jsonOk(res, {
    application,
    documents: documents || [],
    status_history: history || [],
  }, '');
}

/**
 * GET /api/applications/:id/status
 */
async function getApplicationStatus(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'База данных временно недоступна.');
  }

  const { id } = req.params;
  if (!isUuid(id)) {
    return jsonErr(res, 400, 'Некорректный идентификатор заявки.');
  }

  const { data: application, error: appError } = await supabaseAdmin
    .from('applications')
    .select('id, status, user_id, updated_at')
    .eq('id', id)
    .eq('user_id', req.user.id)
    .maybeSingle();

  if (appError) {
    return jsonErr(res, 500, 'Не удалось загрузить заявку.');
  }
  if (!application) {
    return jsonErr(res, 404, 'Заявка не найдена или доступ запрещён.');
  }

  const { data: status_history, error: histError } = await supabaseAdmin
    .from('status_history')
    .select('*')
    .eq('application_id', id)
    .order('changed_at', { ascending: true });

  if (histError) {
    return jsonErr(res, 500, 'Не удалось загрузить историю статусов.');
  }

  return jsonOk(
    res,
    {
      status: application.status,
      status_history: status_history || [],
    },
    ''
  );
}

module.exports = {
  createApplication,
  getUserApplications,
  getApplicationById,
  getApplicationStatus,
};
