const sharp = require('sharp');

const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Проверка изображения для анкеты / документов.
 * @param {Buffer} buffer
 * @param {string} mimeType
 * @returns {Promise<{ valid: boolean, errors: string[] }>}
 */
async function validatePhoto(buffer, mimeType) {
  const errors = [];

  if (!IMAGE_MIME.has(mimeType)) {
    return {
      valid: false,
      errors: [
        'Файл не является поддерживаемым изображением. Используйте форматы JPG, PNG или WebP.',
      ],
    };
  }

  let meta;
  try {
    meta = await sharp(buffer).rotate().metadata();
  } catch {
    return {
      valid: false,
      errors: ['Не удалось обработать файл как изображение. Возможно, файл повреждён.'],
    };
  }

  const w = meta.width || 0;
  const h = meta.height || 0;

  if (w < 400 || h < 400) {
    errors.push('Разрешение слишком низкое (минимум 400×400 пикселей).');
  }

  let stats;
  try {
    stats = await sharp(buffer).rotate().stats();
  } catch {
    return {
      valid: false,
      errors: errors.length ? errors : ['Не удалось проанализировать изображение.'],
    };
  }

  const channels = stats.channels || [];
  let sum = 0;
  let n = 0;
  for (const ch of channels) {
    if (ch && typeof ch.mean === 'number') {
      sum += ch.mean;
      n += 1;
    }
  }
  const brightness = n > 0 ? sum / n : 0;

  if (brightness <= 30) {
    errors.push('Изображение слишком тёмное.');
  }
  if (brightness >= 240) {
    errors.push('Изображение слишком яркое или засвечено.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

module.exports = { validatePhoto };
