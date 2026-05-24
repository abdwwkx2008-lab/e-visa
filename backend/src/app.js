require('dotenv').config();

const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { supabaseAdmin } = require('./config/supabase');

const authRoutes = require('./routes/auth.routes');
const applicationRoutes = require('./routes/application.routes');
const visaCategoriesRoutes = require('./routes/visa-categories.routes');
const uploadRoutes = require('./routes/upload.routes');
const adminRoutes = require('./routes/admin.routes');

const PORT = Number(process.env.PORT) || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5500';
const ADMIN_URL = process.env.ADMIN_URL || 'http://localhost:5500/admin';

const extraOrigins = [];
if (FRONTEND_URL.includes('localhost')) {
  extraOrigins.push(FRONTEND_URL.replace('localhost', '127.0.0.1'));
}
if (ADMIN_URL.includes('localhost')) {
  extraOrigins.push(ADMIN_URL.replace('localhost', '127.0.0.1'));
}

const app = express();

// Serve frontend static files when present (makes local and prod hosting simpler)
try {
  const publicPath = path.join(__dirname, '..', '..', 'frontend', 'public');
  app.use(express.static(publicPath));
} catch (e) {
  // ignore if path not found
}

app.use(helmet());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

function sanitizeValue(value) {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = sanitizeValue(value[key]);
    return out;
  }
  return value;
}

app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') req.query = sanitizeValue(req.query);
  next();
});

const corsOrigins = [FRONTEND_URL, ADMIN_URL, ...extraOrigins].filter(Boolean);
if (process.env.NODE_ENV !== 'production') {
  corsOrigins.push('null');
}
app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
    optionsSuccessStatus: 204,
  })
);
app.options('*', cors({ origin: corsOrigins, credentials: true, optionsSuccessStatus: 204 }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter);

app.use('/api', (req, res, next) => {
  if (req.method !== 'POST') return next();
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) return next();
  const body = req.body || {};
  if (Object.keys(body).length > 0) return next();
  if (req.originalUrl === '/api/auth/logout') return next();
  return res.status(400).json({
    success: false,
    message: 'Тело POST-запроса не может быть пустым.',
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'e-visa-api' });
});

app.get('/api/health/supabase', async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({
      ok: false,
      error: 'Supabase admin client is not configured (check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)',
    });
  }
  try {
    const { error } = await supabaseAdmin.from('profiles').select('id').limit(1);
    if (error) {
      return res.status(503).json({
        ok: false,
        error: error.message,
        hint: 'Run migrations if the table does not exist yet.',
      });
    }
    return res.json({ ok: true, message: 'Supabase connection successful' });
  } catch (err) {
    return res.status(503).json({ ok: false, error: err.message });
  }
});

app.use('/api/applications', applicationRoutes);
app.use('/api/visa-categories', visaCategoriesRoutes);
/* Auth API (Supabase Auth + профили) — см. routes/auth.routes.js */
app.use('/api/auth', authRoutes);
/* Загрузка файлов и документов */
app.use('/api/upload', uploadRoutes);
/* Админ API */
app.use('/api/admin', adminRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Маршрут не найден.',
  });
});

app.use((err, req, res, next) => {
  void req;
  void next;
  res.status(500).json({
    success: false,
    message: 'Внутренняя ошибка сервера',
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`E-Visa API listening on http://localhost:${PORT}`);
  });
}

module.exports = app;
