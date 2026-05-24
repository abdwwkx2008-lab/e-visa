const { supabaseAdmin } = require('../config/supabase');

function jsonOk(res, data = {}, message = '', status = 200) {
  return res.status(status).json({ success: true, data, message });
}

function jsonErr(res, status, message, data = {}) {
  return res.status(status).json({ success: false, data, message });
}

async function getAll(req, res) {
  void req;
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис базы данных временно недоступен.');
  }

  const { data, error } = await supabaseAdmin
    .from('visa_categories')
    .select('*')
    .order('id', { ascending: true });

  if (error) {
    return jsonErr(res, 500, 'Не удалось загрузить категории виз.');
  }

  return jsonOk(res, { categories: data || [] }, '');
}

async function getById(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис базы данных временно недоступен.');
  }

  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) {
    return jsonErr(res, 400, 'Некорректный идентификатор категории.');
  }

  const { data, error } = await supabaseAdmin
    .from('visa_categories')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    return jsonErr(res, 500, 'Не удалось загрузить категорию визы.');
  }
  if (!data) {
    return jsonErr(res, 404, 'Категория визы не найдена.');
  }

  return jsonOk(res, { category: data }, '');
}

module.exports = {
  getAll,
  getById,
};
