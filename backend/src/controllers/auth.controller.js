const { supabaseAnon, supabaseAdmin } = require('../config/supabase');

function jsonOk(res, data = {}, message = '', status = 200) {
  return res.status(status).json({ success: true, data, message });
}

function jsonErr(res, status, message, data = {}) {
  return res.status(status).json({ success: false, data, message });
}

function mapAuthError(error) {
  if (!error?.message) return 'Произошла ошибка аутентификации.';
  const msg = error.message.toLowerCase();
  if (msg.includes('invalid login') || msg.includes('invalid credentials')) {
    return 'Неверный email или пароль.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Подтвердите адрес электронной почты перед входом.';
  }
  if (msg.includes('user already registered')) {
    return 'Пользователь с таким email уже зарегистрирован.';
  }
  if (msg.includes('password')) {
    return 'Пароль не соответствует требованиям безопасности.';
  }
  return error.message;
}

/**
 * POST /api/auth/register
 * body: full_name, email, password, phone (опционально)
 */
async function register(req, res) {
  if (!supabaseAnon || !supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис аутентификации временно недоступен.');
  }

  const { full_name, email, password, phone } = req.body || {};

  if (!full_name || typeof full_name !== 'string') {
    return jsonErr(res, 400, 'Укажите ФИО.');
  }
  if (!email || typeof email !== 'string') {
    return jsonErr(res, 400, 'Укажите email.');
  }
  if (!password || typeof password !== 'string') {
    return jsonErr(res, 400, 'Укажите пароль.');
  }
  if (password.length < 6) {
    return jsonErr(res, 400, 'Пароль должен содержать не менее 6 символов.');
  }

  const emailNorm = email.trim().toLowerCase();

  // Создаём пользователя через admin API и сразу помечаем email подтверждённым
  const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email: emailNorm,
    password,
    user_metadata: {
      full_name: full_name.trim(),
      ...(phone != null && phone !== '' ? { phone: String(phone).trim() } : {}),
    },
    email_confirm: true,
  });

  if (createErr) {
    return jsonErr(res, 400, mapAuthError(createErr));
  }

  const user = created && created.user ? created.user : null;

  // Обновляем профиль при необходимости (если триггеры не создали профиль)
  if (user && phone != null && String(phone).trim() !== '') {
    try {
      await supabaseAdmin
        .from('profiles')
        .upsert(
          {
            id: user.id,
            full_name: full_name.trim(),
            phone: String(phone).trim(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
    } catch (e) {
      // не критично — продолжаем
    }
  }

  // Попробуем сразу залогинить пользователя и вернуть сессию клиенту
  let session = null;
  try {
    const { data: signInData, error: signInErr } = await supabaseAnon.auth.signInWithPassword({
      email: emailNorm,
      password,
    });
    if (!signInErr && signInData && signInData.session) {
      const s = signInData.session;
      session = {
        access_token: s.access_token,
        refresh_token: s.refresh_token,
        expires_in: s.expires_in,
        expires_at: s.expires_at,
        token_type: s.token_type,
      };
    }
  } catch (e) {
    // ignore
  }

  const message = session ? 'Регистрация и вход выполнены.' : 'Регистрация успешна. Выполните вход.';

  return jsonOk(
    res,
    {
      user: user
        ? {
            id: user.id,
            email: user.email,
            user_metadata: user.user_metadata,
          }
        : null,
      session,
    },
    message,
    201
  );
}

/**
 * POST /api/auth/login
 */
async function login(req, res) {
  if (!supabaseAnon) {
    return jsonErr(res, 503, 'Сервис аутентификации временно недоступен.');
  }

  const { email, password } = req.body || {};

  if (!email || !password) {
    return jsonErr(res, 400, 'Укажите email и пароль.');
  }

  const { data, error } = await supabaseAnon.auth.signInWithPassword({
    email: String(email).trim().toLowerCase(),
    password,
  });

  if (error || !data.session) {
    return jsonErr(
      res,
      401,
      error ? mapAuthError(error) : 'Не удалось выполнить вход.'
    );
  }

  const { session, user } = data;

  return jsonOk(res, {
    session: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      expires_at: session.expires_at,
      token_type: session.token_type,
    },
    user: user
      ? {
          id: user.id,
          email: user.email,
          user_metadata: user.user_metadata,
        }
      : null,
  }, 'Вход выполнен успешно.');
}

/**
 * POST /api/auth/logout — завершить сессию (отозвать refresh-токены для JWT)
 */
async function logout(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис аутентификации временно недоступен.');
  }

  const token = req.accessToken;
  if (!token) {
    return jsonErr(res, 401, 'Требуется авторизация.');
  }

  const { error } = await supabaseAdmin.auth.admin.signOut(token, 'global');

  if (error) {
    return jsonErr(res, 400, 'Не удалось завершить сессию. Попробуйте снова.');
  }

  return jsonOk(res, {}, 'Вы вышли из системы.');
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res) {
  const u = req.user;
  return jsonOk(
    res,
    {
      profile: {
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        phone: u.phone,
        passport_number: u.passport_number,
        date_of_birth: u.date_of_birth,
        nationality: u.nationality,
        is_admin: u.is_admin,
        created_at: u.created_at,
        updated_at: u.updated_at,
      },
    },
    ''
  );
}

const ALLOWED_PROFILE_FIELDS = new Set([
  'full_name',
  'phone',
  'passport_number',
  'date_of_birth',
  'nationality',
]);

/**
 * PUT /api/auth/profile
 */
async function updateProfile(req, res) {
  if (!supabaseAdmin) {
    return jsonErr(res, 503, 'Сервис временно недоступен.');
  }

  const body = req.body || {};
  const payload = {};

  for (const key of ALLOWED_PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      let val = body[key];
      if (key === 'date_of_birth') {
        payload[key] = val === null || val === '' ? null : val;
      } else if (typeof val === 'string') {
        payload[key] = val.trim() === '' ? null : val.trim();
      } else if (val != null) {
        payload[key] = val;
      } else {
        payload[key] = null;
      }
    }
  }

  if (Object.keys(payload).length === 0) {
    return jsonErr(res, 400, 'Нет полей для обновления.');
  }

  payload.updated_at = new Date().toISOString();

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update(payload)
    .eq('id', req.user.id)
    .select()
    .single();

  if (error) {
    return jsonErr(res, 400, 'Не удалось обновить профиль. Проверьте введённые данные.');
  }

  return jsonOk(
    res,
    {
      profile: {
        id: data.id,
        email: req.user.email,
        full_name: data.full_name,
        phone: data.phone,
        passport_number: data.passport_number,
        date_of_birth: data.date_of_birth,
        nationality: data.nationality,
        is_admin: Boolean(data.is_admin),
        created_at: data.created_at,
        updated_at: data.updated_at,
      },
    },
    'Профиль обновлён.'
  );
}

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
};
