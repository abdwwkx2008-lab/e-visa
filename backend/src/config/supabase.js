require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const ws = require('ws');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  console.warn('[supabase] SUPABASE_URL не задан');
}

const supabaseOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  realtime: {
    transport: ws,
  },
};

/**
 * Публичный клиент (anon key): регистрация, вход, проверка JWT через getUser().
 */
const supabaseAnon =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, supabaseOptions)
    : null;

/**
 * Сервисный клиент (service role): обход RLS, admin API (signOut по JWT), обновление профилей с сервера.
 */
const supabaseAdmin =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, supabaseOptions)
    : null;

module.exports = { supabaseAnon, supabaseAdmin };
