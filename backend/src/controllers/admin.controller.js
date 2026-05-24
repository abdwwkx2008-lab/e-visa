const { supabaseAdmin } = require('../config/supabase');
const { uploadFile, BUCKETS } = require('../services/storage.service');
const {
  notifyStatusChange,
  notifyVisaReady,
  notifyTelegramTest,
} = require('../services/telegram.service');

const ALLOWED_STATUSES = new Set([
  'submitted',
  'documents_review',
  'sent_to_bishkek',
  'visa_processing',
  'visa_ready',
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

function escapeIlikePattern(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function startOfTodayUtcIso() {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())).toISOString();
}

function startOfWeekMondayUtcIso() {
  const n = new Date();
  const dow = n.getUTCDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(
    Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + diffToMonday)
  );
  monday.setUTCHours(0, 0, 0, 0);
  return monday.toISOString();
}

async function fetchClientName(userId) {
  const { data } = await supabaseAdmin
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();
  return data?.full_name || '—';
}

/**
 * GET /api/admin/applications
 */
async function getAllApplications(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const statusFilter =
    req.query.status != null && String(req.query.status).trim() !== ''
      ? String(req.query.status).trim()
      : null;
  let search =
    req.query.search != null && String(req.query.search).trim() !== ''
      ? String(req.query.search).trim()
      : null;
  if (search) {
    search = search.replace(/,/g, ' ').replace(/\s+/g, ' ').trim() || null;
  }

  if (statusFilter && !ALLOWED_STATUSES.has(statusFilter)) {
    return jsonErr(res, 400, 'Некорректный фильтр статуса.');
  }

  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const baseSelect =
    '*, profiles ( id, full_name, phone, passport_number, date_of_birth, nationality, is_admin, created_at, updated_at )';

  let query = supabaseAdmin
    .from('applications')
    .select(baseSelect, { count: 'exact' })
    .order('created_at', { ascending: false });

  if (statusFilter) {
    query = query.eq('status', statusFilter);
  }

  if (search) {
    const safe = escapeIlikePattern(search);
    const pattern = `%${safe}%`;
    query = query.or(
      `full_name.ilike.${pattern},passport_number.ilike.${pattern}`
    );
  }

  const { data: rows, error: dataError, count } = await query.range(from, to);

  if (dataError) {
    return jsonErr(res, 500, 'Не удалось загрузить заявки.');
  }

  const total = typeof count === 'number' ? count : 0;

  return jsonOk(res, {
    applications: rows || [],
    pagination: {
      page,
      limit,
      total,
      total_pages: limit > 0 ? Math.ceil(total / limit) : 0,
    },
  }, '');
}

/**
 * GET /api/admin/applications/:id
 */
async function getApplicationDetail(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const { id } = req.params;
  if (!isUuid(id)) {
    return jsonErr(res, 400, 'Некорректный идентификатор заявки.');
  }

  const { data: application, error: appErr } = await supabaseAdmin
    .from('applications')
    .select(
      '*, profiles ( id, full_name, phone, passport_number, date_of_birth, nationality, is_admin, created_at, updated_at ), visa_categories ( id, name, name_ru, price_usd, price_kgs )'
    )
    .eq('id', id)
    .maybeSingle();

  if (appErr) {
    return jsonErr(res, 500, 'Не удалось загрузить заявку.');
  }
  if (!application) {
    return jsonErr(res, 404, 'Заявка не найдена.');
  }

  const [{ data: documents, error: docErr }, { data: status_history, error: histErr }] =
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
    status_history: status_history || [],
  }, '');
}

/**
 * PUT /api/admin/applications/:id/status
 */
async function updateApplicationStatus(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const { id } = req.params;
  if (!isUuid(id)) {
    return jsonErr(res, 400, 'Некорректный идентификатор заявки.');
  }

  const newStatus =
    req.body && req.body.status != null ? String(req.body.status).trim() : '';

  if (!ALLOWED_STATUSES.has(newStatus)) {
    return jsonErr(res, 400, 'Укажите корректный статус заявки.');
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('applications')
    .select('id, user_id, status')
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) {
    return jsonErr(res, 500, 'Не удалось загрузить заявку.');
  }
  if (!existing) {
    return jsonErr(res, 404, 'Заявка не найдена.');
  }

  if (existing.status === newStatus) {
    return jsonOk(res, { application: existing }, 'Статус без изменений.');
  }

  const { data: updated, error: updErr } = await supabaseAdmin
    .from('applications')
    .update({
      status: newStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (updErr) {
    return jsonErr(res, 400, 'Не удалось обновить статус.');
  }

  try {
    const clientName = await fetchClientName(existing.user_id);
    if (newStatus === 'visa_ready') {
      await notifyVisaReady({ id }, { full_name: clientName });
    } else {
      await notifyStatusChange({ id }, newStatus, { full_name: clientName });
    }
  } catch (e) {
    console.error('[notifyStatusChange]', e.message);
  }

  return jsonOk(res, { application: updated }, 'Статус заявки обновлён.');
}

/**
 * POST /api/admin/applications/:id/visa
 */
async function uploadVisaPdf(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const { id } = req.params;
  if (!isUuid(id)) {
    return jsonErr(res, 400, 'Некорректный идентификатор заявки.');
  }

  if (!req.file || !req.file.buffer) {
    return jsonErr(res, 400, 'Файл не загружен. Прикрепите PDF в поле «file».');
  }

  if (req.file.mimetype !== 'application/pdf') {
    return jsonErr(res, 400, 'Допускается только файл в формате PDF.');
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('applications')
    .select('id, user_id, status')
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) {
    return jsonErr(res, 500, 'Не удалось загрузить заявку.');
  }
  if (!existing) {
    return jsonErr(res, 404, 'Заявка не найдена.');
  }

  const oldStatus = existing.status;

  let publicUrl;
  try {
    publicUrl = await uploadFile(
      req.file.buffer,
      req.file.originalname || 'visa.pdf',
      'application/pdf',
      BUCKETS.VISAS
    );
  } catch (e) {
    return jsonErr(res, 500, 'Не удалось сохранить файл визы в хранилище.');
  }

  const { data: updated, error: updErr } = await supabaseAdmin
    .from('applications')
    .update({
      visa_pdf_url: publicUrl,
      status: 'visa_ready',
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (updErr) {
    return jsonErr(res, 400, 'Не удалось обновить заявку.');
  }

  try {
    const clientName = await fetchClientName(existing.user_id);
    if (oldStatus !== 'visa_ready') {
      await notifyVisaReady({ id, visa_pdf_url: publicUrl }, { full_name: clientName });
    }
  } catch (e) {
    console.error('[notifyStatusChange visa]', e.message);
  }

  return jsonOk(res, { application: updated }, 'PDF визы загружен, статус: виза готова.', 201);
}

/**
 * GET /api/admin/test/telegram
 */
async function testTelegram(req, res) {
  try {
    await notifyTelegramTest();
    return jsonOk(res, {}, 'Тестовое сообщение отправлено в Telegram.');
  } catch (e) {
    console.error('[testTelegram]', e.message);
    return jsonErr(res, 500, 'Не удалось отправить тестовое сообщение в Telegram.');
  }
}

/**
 * GET /api/admin/stats
 */
async function getStats(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const todayStart = startOfTodayUtcIso();
  const weekStart = startOfWeekMondayUtcIso();

  const statusKeys = [
    'submitted',
    'documents_review',
    'sent_to_bishkek',
    'visa_processing',
    'visa_ready',
  ];

  const [
    totalRes,
    newTodayRes,
    newWeekRes,
    ...perStatusRes
  ] = await Promise.all([
    supabaseAdmin.from('applications').select('*', { count: 'exact', head: true }),
    supabaseAdmin
      .from('applications')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', todayStart),
    supabaseAdmin
      .from('applications')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', weekStart),
    ...statusKeys.map((s) =>
      supabaseAdmin
        .from('applications')
        .select('*', { count: 'exact', head: true })
        .eq('status', s)
    ),
  ]);

  if (
    totalRes.error ||
    newTodayRes.error ||
    newWeekRes.error ||
    perStatusRes.some((r) => r.error)
  ) {
    return jsonErr(res, 500, 'Не удалось собрать статистику.');
  }

  const by_status = {
    submitted: perStatusRes[0].count ?? 0,
    documents_review: perStatusRes[1].count ?? 0,
    sent_to_bishkek: perStatusRes[2].count ?? 0,
    visa_processing: perStatusRes[3].count ?? 0,
    visa_ready: perStatusRes[4].count ?? 0,
  };

  return jsonOk(res, {
    total: totalRes.count ?? 0,
    by_status,
    new_today: newTodayRes.count ?? 0,
    new_this_week: newWeekRes.count ?? 0,
  }, '');
}

/**
 * GET /api/admin/clients
 */
async function getAllClients(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return jsonErr(res, 500, 'Не удалось загрузить список клиентов.');
  }

  return jsonOk(res, { clients: data || [] }, '');
}

module.exports = {
  getAllApplications,
  getApplicationDetail,
  updateApplicationStatus,
  uploadVisaPdf,
  testTelegram,
  getStats,
  getAllClients,
};
