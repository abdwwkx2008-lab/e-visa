const { supabaseAnon, supabaseAdmin } = require('../config/supabase');

/**
 * Проверяет JWT Supabase из заголовка Authorization: Bearer <token>,
 * загружает профиль из public.profiles и записывает в req.user.
 */
async function requireAuth(req, res, next) {
  if (!supabaseAnon || !supabaseAdmin) {
    return res.status(503).json({
      success: false,
      data: {},
      message: 'Сервис аутентификации временно недоступен.',
    });
  }

  const authHeader = req.headers.authorization;
  const token =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      data: {},
      message: 'Требуется авторизация. Укажите токен в заголовке Authorization.',
    });
  }

  try {
    const {
      data: { user },
      error: userError,
    } = await supabaseAnon.auth.getUser(token);

    if (userError || !user) {
      return res.status(401).json({
        success: false,
        data: {},
        message: 'Недействительный или просроченный токен. Выполните вход снова.',
      });
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      return res.status(500).json({
        success: false,
        data: {},
        message: 'Не удалось загрузить профиль пользователя.',
      });
    }

    const meta = user.user_metadata || {};

    req.accessToken = token;
    req.user = {
      id: user.id,
      email: user.email,
      full_name: profile?.full_name ?? meta.full_name ?? null,
      phone: profile?.phone ?? meta.phone ?? null,
      passport_number: profile?.passport_number ?? null,
      date_of_birth: profile?.date_of_birth ?? null,
      nationality: profile?.nationality ?? null,
      created_at: profile?.created_at ?? null,
      updated_at: profile?.updated_at ?? null,
      is_admin: Boolean(profile?.is_admin),
    };

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      data: {},
      message: 'Ошибка проверки токена. Выполните вход снова.',
    });
  }
}

module.exports = { requireAuth };
