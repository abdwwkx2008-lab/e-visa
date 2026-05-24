require('dotenv').config();
const { supabaseAdmin } = require('../src/config/supabase');

if (!supabaseAdmin) {
  console.error('supabaseAdmin не инициализирован. Проверьте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const rows = [
  { name: 'tourist_30d', name_ru: 'Туристическая 30 дней', description: 'Tourism purpose visa for short stay.', description_ru: 'Туристическая виза для краткосрочного пребывания.', price_usd: 60.0, price_kgs: 5200.0, processing_days_min: 5, processing_days_max: 7, validity_days: 30 },
  { name: 'tourist_60d', name_ru: 'Туристическая 60 дней', description: 'Tourism purpose visa for medium stay.', description_ru: 'Туристическая виза для пребывания до 60 дней.', price_usd: 80.0, price_kgs: 6900.0, processing_days_min: 5, processing_days_max: 7, validity_days: 60 },
  { name: 'tourist_90d', name_ru: 'Туристическая 90 дней', description: 'Tourism purpose visa for extended short stay.', description_ru: 'Туристическая виза для пребывания до 90 дней.', price_usd: 100.0, price_kgs: 8600.0, processing_days_min: 7, processing_days_max: 10, validity_days: 90 },
  { name: 'business_single', name_ru: 'Деловая (однократная)', description: 'Single-entry business visa.', description_ru: 'Однократная деловая виза для переговоров и встреч.', price_usd: 90.0, price_kgs: 7800.0, processing_days_min: 5, processing_days_max: 7 },
  { name: 'business_multi', name_ru: 'Деловая (многократная)', description: 'Multiple-entry business visa.', description_ru: 'Многократная деловая виза.', price_usd: 150.0, price_kgs: 12900.0, processing_days_min: 7, processing_days_max: 10 },
  { name: 'transit', name_ru: 'Транзитная', description: 'Transit visa for crossing Kyrgyzstan.', description_ru: 'Транзитная виза для пересечения территории КР.', price_usd: 40.0, price_kgs: 3500.0, processing_days_min: 1, processing_days_max: 3, validity_days: 3 },
  { name: 'student', name_ru: 'Студенческая', description: 'Visa for education in Kyrgyzstan.', description_ru: 'Виза для обучения в Кыргызстане.', price_usd: 70.0, price_kgs: 6000.0, processing_days_min: 10, processing_days_max: 14 },
  { name: 'work', name_ru: 'Рабочая', description: 'Visa for legal employment in Kyrgyzstan.', description_ru: 'Виза для трудовой деятельности.', price_usd: 120.0, price_kgs: 10300.0, processing_days_min: 14, processing_days_max: 21 },
];

(async () => {
  try {
    // check existing
    const { data: exist, error: exErr } = await supabaseAdmin.from('visa_categories').select('id,name').limit(1);
    if (exErr) {
      console.error('Ошибка при чтении таблицы visa_categories:', exErr.message || exErr);
      process.exit(2);
    }
    if (exist && exist.length) {
      console.log('Таблица visa_categories уже содержит данные. Отмена операции.');
      process.exit(0);
    }

    const { data, error } = await supabaseAdmin.from('visa_categories').insert(rows).select();
    if (error) {
      console.error('Ошибка при вставке seed-данных:', error.message || error);
      process.exit(3);
    }
    console.log('Вставлено категорий:', (data && data.length) || 0);
    process.exit(0);
  } catch (e) {
    console.error('Неожиданная ошибка:', e.message || e);
    process.exit(10);
  }
})();
