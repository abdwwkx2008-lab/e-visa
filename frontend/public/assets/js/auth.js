/**
 * E-Visa — клиент Supabase Auth и проверка сессии
 */
const SUPABASE_URL = 'https://qezwxmcaldvewprfykni.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFlend4bWNhbGR2ZXdwcmZ5a25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NDk2NTIsImV4cCI6MjA5NDIyNTY1Mn0.-sFEysQwISjRrqiMCV7vYFnv1P281Cu3BTFxRHUyW2Y';

if (typeof window !== 'undefined' && !window.BASE_URL) {
  window.BASE_URL = (function () {
    try {
      if (window.location.protocol === 'file:') return 'http://localhost:3000';
      var host = window.location.hostname || '';
      if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
        return 'http://localhost:3000';
      }
    } catch (e) {
      return '';
    }
    return '';
  })();
}

let supabaseClient = null;

function promiseTimeout(promise, ms, message) {
  var timer = null;
  return Promise.race([
    promise,
    new Promise(function (_, reject) {
      timer = setTimeout(function () {
        reject(new Error(message || 'Timeout')); 
      }, ms);
    }),
  ]).finally(function () {
    if (timer) clearTimeout(timer);
  });
}

function initSupabase() {
  if (!supabaseClient) {
    var sdk = typeof window !== 'undefined' ? window.supabase : null;
    if (!sdk || typeof sdk.createClient !== 'function') {
      console.error('[auth] Supabase SDK не загружен.');
      return null;
    }
    supabaseClient = sdk.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storage: typeof window !== 'undefined' ? window.localStorage : undefined,
      },
    });
  }
  return supabaseClient;
}

function loginPageHref() {
  var path = typeof window !== 'undefined' && window.location.pathname ? window.location.pathname : '';
  if (path.indexOf('/dashboard') !== -1 || path.indexOf('dashboard') !== -1) {
    return '../login.html';
  }
  return 'login.html';
}

/**
 * Проверка авторизации; при отсутствии сессии — редирект на страницу входа.
 * @returns {Promise<object|null>} session или null после редиректа
 */
async function requireAuth() {
  var client = initSupabase();
  if (!client) {
    window.location.href = loginPageHref();
    return null;
  }

  try {
    var result = await promiseTimeout(
      client.auth.getSession(),
      5000,
      'Проверка авторизации заняла слишком много времени. Обновите страницу.'
    );
    var session = result?.data?.session || null;

    if (!session && typeof client.auth.refreshSession === 'function') {
      console.warn('[auth] no active session, trying refreshSession');
      var refreshResult = await promiseTimeout(
        client.auth.refreshSession(),
        5000,
        'Попытка обновления сессии заняла слишком много времени. Обновите страницу.'
      );
      if (!refreshResult?.error) {
        session = refreshResult?.data?.session || null;
      }
    }

    if (!session) {
      window.location.href = loginPageHref();
      return null;
    }
    return session;
  } catch (err) {
    console.error('[auth] requireAuth failed:', err);
    window.location.href = loginPageHref();
    return null;
  }
}

/**
 * Текущий пользователь Supabase Auth.
 */
async function getCurrentUser() {
  var client = initSupabase();
  if (!client) return null;
  try {
    var result = await promiseTimeout(
      client.auth.getUser(),
      5000,
      'Не удалось загрузить пользователя.'
    );
    if ((result.error || !result.data || !result.data.user) && typeof client.auth.refreshSession === 'function') {
      console.warn('[auth] getCurrentUser failed, trying refreshSession');
      await promiseTimeout(
        client.auth.refreshSession(),
        5000,
        'Попытка обновления сессии заняла слишком много времени. Обновите страницу.'
      );
      result = await promiseTimeout(
        client.auth.getUser(),
        5000,
        'Не удалось загрузить пользователя после обновления сессии.'
      );
    }
    if (result.error || !result.data || !result.data.user) return null;
    return result.data.user;
  } catch (err) {
    console.error('[auth] getCurrentUser failed:', err);
    return null;
  }
}

/**
 * Выход и редирект на вход.
 */
async function logout() {
  var client = initSupabase();
  if (client) await client.auth.signOut();
  window.location.href = loginPageHref();
}

window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;
window.initSupabase = initSupabase;
window.requireAuth = requireAuth;
window.getCurrentUser = getCurrentUser;
window.logout = logout;
