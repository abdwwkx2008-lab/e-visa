require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');

const token = process.env.TELEGRAM_BOT_TOKEN;
const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;

let bot = null;
if (token && String(token).trim()) {
  bot = new TelegramBot(token.trim(), { polling: false });
}

const ADMIN_URL = process.env.ADMIN_URL || 'http://localhost:5500/admin';

const STATUS_LABELS = {
  submitted: '📤 Заявка отправлена',
  documents_review: '🔍 Документы проверяются',
  sent_to_bishkek: '✈️ Заявка отправлена в Бишкек',
  visa_processing: '⚙️ Виза готовится',
  visa_ready: '✅ Виза готова',
};

function escapeHtml(text) {
  if (text == null || text === '') return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function sendTelegram(html) {
  if (!bot || !adminChatId) {
    console.log('[telegram]', html.replace(/<[^>]+>/g, ''));
    return;
  }
  try {
    await bot.sendMessage(adminChatId, html, { parse_mode: 'HTML' });
  } catch (err) {
    console.error('[telegram] Ошибка отправки:', err.message);
    console.log('[telegram fallback]', html.replace(/<[^>]+>/g, ''));
  }
}

function buildAdminLink(appId) {
  const base = ADMIN_URL.replace(/\/$/, '');
  return `${base}/application-detail.html?id=${encodeURIComponent(appId)}`;
}

/**
 * @param {object} application — строка заявки (после insert)
 * @param {object} user — { full_name, email, phone }
 */
async function notifyNewApplication(application, user) {
  const visaName =
    application.visa_category_name_ru ||
    application.visa_category_name ||
    application.visa_category ||
    '—';
  const docsCount =
    application.documents_count != null ? application.documents_count : 0;
  const appId = application.id || '—';
  const link = buildAdminLink(appId);

  const message =
    '🆕 <b>НОВАЯ ЗАЯВКА</b>\n\n' +
    `👤 <b>Клиент:</b> ${escapeHtml(user.full_name || '—')}\n` +
    `📧 <b>Email:</b> ${escapeHtml(user.email || '—')}\n` +
    `📱 <b>Телефон:</b> ${escapeHtml(user.phone || '—')}\n\n` +
    `🪪 <b>Виза:</b> ${escapeHtml(visaName)}\n` +
    `📅 <b>Дата въезда:</b> ${escapeHtml(application.entry_date || '—')}\n` +
    `📅 <b>Дата выезда:</b> ${escapeHtml(application.exit_date || '—')}\n\n` +
    `🆔 <b>ID заявки:</b> <code>${escapeHtml(appId)}</code>\n` +
    `📎 <b>Документов:</b> ${docsCount}\n\n` +
    `<a href="${escapeHtml(link)}">Открыть в админ-панели</a>`;

  await sendTelegram(message);
}

/**
 * @param {object} application — минимум { id }
 * @param {string} newStatus
 * @param {object} user — { full_name }
 */
async function notifyStatusChange(application, newStatus, user) {
  const label = STATUS_LABELS[newStatus] || newStatus;
  const appId = application.id || '—';

  const message =
    '📊 <b>СТАТУС ИЗМЕНЁН</b>\n\n' +
    `👤 ${escapeHtml(user.full_name || '—')}\n` +
    `🆔 <b>ID заявки:</b> <code>${escapeHtml(appId)}</code>\n` +
    `📌 <b>Новый статус:</b> ${escapeHtml(label)}\n` +
    `<a href="${escapeHtml(buildAdminLink(appId))}">Открыть в админ-панели</a>`;

  await sendTelegram(message);
}

/**
 * @param {object} application — минимум { id, visa_pdf_url }
 * @param {object} user — { full_name }
 */
async function notifyVisaReady(application, user) {
  const appId = application.id || '—';
  const link = buildAdminLink(appId);

  const message =
    '🎉 <b>ВИЗА ГОТОВА</b>\n\n' +
    `👤 ${escapeHtml(user.full_name || '—')}\n` +
    `🆔 <b>ID заявки:</b> <code>${escapeHtml(appId)}</code>\n` +
    `✅ <b>Статус:</b> ${escapeHtml(STATUS_LABELS.visa_ready)}\n` +
    (application.visa_pdf_url
      ? `📄 <b>PDF визы:</b> <a href="${escapeHtml(application.visa_pdf_url)}">Открыть файл</a>\n`
      : '') +
    `\n<a href="${escapeHtml(link)}">Открыть в админ-панели</a>`;

  await sendTelegram(message);
}

async function notifyTelegramTest() {
  const message =
    '🧪 <b>ТЕСТОВОЕ СООБЩЕНИЕ</b>\n\n' +
    'Это проверка подключения Telegram-бота для E-Visa Notifications.';
  await sendTelegram(message);
}

module.exports = {
  notifyNewApplication,
  notifyStatusChange,
  notifyVisaReady,
  notifyTelegramTest,
};
