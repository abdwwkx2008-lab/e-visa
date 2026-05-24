const path = require('path');
const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');

const BUCKETS = {
  DOCUMENTS: 'documents',
  VISAS: 'visas',
};

function sanitizeFilename(name) {
  const base = path.basename(name || 'file').replace(/[^\w.\-\u0400-\u04FF]/g, '_');
  return base.slice(0, 180) || 'file';
}

/**
 * Загружает файл в Supabase Storage и возвращает публичный URL.
 * @param {Buffer} buffer
 * @param {string} filename
 * @param {string} mimeType
 * @param {string} bucket — имя корзины: 'documents' | 'visas'
 * @returns {Promise<string>}
 */
async function uploadFile(buffer, filename, mimeType, bucket) {
  if (!supabaseAdmin) {
    throw new Error('Хранилище недоступно.');
  }

  const safe = sanitizeFilename(filename);
  const storagePath = `${crypto.randomUUID()}_${safe}`;

  const { error } = await supabaseAdmin.storage.from(bucket).upload(storagePath, buffer, {
    contentType: mimeType,
    upsert: false,
  });

  if (error) {
    throw new Error(error.message || 'Не удалось загрузить файл.');
  }

  const { data } = supabaseAdmin.storage.from(bucket).getPublicUrl(storagePath);
  return data.publicUrl;
}

/**
 * Удаляет объект по пути внутри корзины (не полный URL).
 * @param {string} bucket
 * @param {string} storagePath — ключ объекта в корзине
 */
async function deleteFile(bucket, storagePath) {
  if (!supabaseAdmin) {
    throw new Error('Хранилище недоступно.');
  }

  const { error } = await supabaseAdmin.storage.from(bucket).remove([storagePath]);

  if (error) {
    throw new Error(error.message || 'Не удалось удалить файл.');
  }

  return true;
}

module.exports = {
  uploadFile,
  deleteFile,
  BUCKETS,
};
