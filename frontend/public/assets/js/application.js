var FALLBACK_CATEGORIES = [
  { id: 1, name_ru: 'Туристическая 30 дней', price_usd: 60, price_kgs: 5200, processing: '5–7 дней' },
  { id: 2, name_ru: 'Туристическая 60 дней', price_usd: 80, price_kgs: 6900, processing: '5–7 дней' },
  { id: 3, name_ru: 'Туристическая 90 дней', price_usd: 100, price_kgs: 8600, processing: '7–10 дней' },
  { id: 4, name_ru: 'Деловая (однократная)', price_usd: 90, price_kgs: 7800, processing: '5–7 дней' },
  { id: 5, name_ru: 'Деловая (многократная)', price_usd: 150, price_kgs: 12900, processing: '7–10 дней' },
  { id: 6, name_ru: 'Транзитная', price_usd: 40, price_kgs: 3500, processing: '1–3 дня' },
  { id: 7, name_ru: 'Студенческая', price_usd: 70, price_kgs: 6000, processing: '10–14 дней' },
  { id: 8, name_ru: 'Рабочая', price_usd: 120, price_kgs: 10300, processing: '14–21 день' },
];

var state = {
  step: 1,
  visaCategory: null,
  categories: FALLBACK_CATEGORIES,
  formData: {},
  uploadedFiles: {
    passport_scan: null,
    portrait_photo: null,
    other: [],
  },
};

function el(id) {
  return document.getElementById(id);
}

function setLoading(flag, text) {
  var overlay = el('global-spinner');
  var label = el('global-spinner-label');
  if (!overlay) return;
  overlay.hidden = !flag;
  if (flag && label && text) label.textContent = text;
}

function setError(text) {
  var box = el('wizard-error');
  if (!box) return;
  box.textContent = text || '';
  box.hidden = !text;
}

function fillProfileDefaults(user) {
  if (!user) return;
  var meta = user.user_metadata || {};
  if (!el('full_name').value && meta.full_name) el('full_name').value = meta.full_name;
  if (!el('phone').value && meta.phone) el('phone').value = meta.phone;
  if (!el('email').value && user.email) el('email').value = user.email;
}

function getStatusLineForStep(n) {
  var titles = {
    1: 'Шаг 1 из 4: выбор категории визы',
    2: 'Шаг 2 из 4: личные данные',
    3: 'Шаг 3 из 4: загрузка документов',
    4: 'Шаг 4 из 4: проверка и отправка',
  };
  return titles[n] || '';
}

function renderProgress() {
  var p = el('progress-fill');
  var s = el('step-status');
  if (p) p.style.width = String((state.step / 4) * 100) + '%';
  if (s) s.textContent = getStatusLineForStep(state.step);
}

function renderCategoryCards() {
  var wrap = el('category-list');
  if (!wrap) return;
  wrap.innerHTML = state.categories
    .map(function (c) {
      var active = state.visaCategory && Number(state.visaCategory.id) === Number(c.id);
      return (
        '<label class="visa-card' +
        (active ? ' is-active' : '') +
        '">' +
        '<input type="radio" name="visa_category" value="' +
        c.id +
        '"' +
        (active ? ' checked' : '') +
        ' />' +
        '<div class="visa-card-title">' +
        c.name_ru +
        '</div>' +
        '<div class="visa-card-meta">$' +
        c.price_usd +
        ' / ' +
        c.price_kgs +
        ' сом</div>' +
        '<div class="visa-card-meta">Срок: ' +
        c.processing +
        '</div>' +
        '</label>'
      );
    })
    .join('');

  wrap.querySelectorAll('input[name="visa_category"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var selected = state.categories.find(function (x) {
        return Number(x.id) === Number(r.value);
      });
      state.visaCategory = selected || null;
      renderCategoryCards();
      updateNavButtons();
    });
  });
}

function collectFormData() {
  state.formData = {
    full_name: el('full_name').value.trim(),
    date_of_birth: el('date_of_birth').value,
    passport_number: el('passport_number').value.trim(),
    passport_expiry: el('passport_expiry').value,
    nationality: el('nationality').value.trim(),
    phone: el('phone').value.trim(),
    email: el('email').value.trim(),
    purpose_of_visit: el('purpose_of_visit').value,
    entry_date: el('entry_date').value,
    exit_date: el('exit_date').value,
    additional_info: el('additional_info').value.trim(),
  };
}

function validateStep(n, showError) {
  if (n === 1) {
    if (!state.visaCategory) {
      if (showError) setError('Выберите категорию визы, чтобы продолжить.');
      return false;
    }
    return true;
  }
  if (n === 2) {
    collectFormData();
    var f = state.formData;
    var required = [
      ['full_name', 'Укажите ФИО.'],
      ['date_of_birth', 'Укажите дату рождения.'],
      ['passport_number', 'Укажите номер паспорта.'],
      ['passport_expiry', 'Укажите срок действия паспорта.'],
      ['nationality', 'Укажите гражданство.'],
      ['phone', 'Укажите телефон.'],
      ['email', 'Укажите email.'],
      ['purpose_of_visit', 'Выберите цель визита.'],
      ['entry_date', 'Укажите дату въезда.'],
      ['exit_date', 'Укажите дату выезда.'],
    ];
    for (var i = 0; i < required.length; i++) {
      if (!f[required[i][0]]) {
        if (showError) setError(required[i][1]);
        return false;
      }
    }
    if (new Date(f.exit_date) < new Date(f.entry_date)) {
      if (showError) setError('Дата выезда не может быть раньше даты въезда.');
      return false;
    }
    return true;
  }
  if (n === 3) {
    if (!state.uploadedFiles.passport_scan || !state.uploadedFiles.portrait_photo) {
      if (showError) setError('Загрузите обязательные документы: скан паспорта и фото лица.');
      return false;
    }
    return true;
  }
  return true;
}

function renderStep() {
  for (var i = 1; i <= 4; i++) {
    var block = el('step-' + i);
    if (block) block.hidden = i !== state.step;
  }
  renderProgress();
  if (state.step === 4) renderReview();
  updateNavButtons();
}

function updateNavButtons() {
  var prevBtn = el('btn-prev');
  var nextBtn = el('btn-next');
  var submitBtn = el('btn-submit');

  if (prevBtn) prevBtn.hidden = state.step === 1;
  if (nextBtn) {
    nextBtn.hidden = state.step === 4;
    nextBtn.disabled = !validateStep(state.step, false);
  }
  if (submitBtn) submitBtn.hidden = state.step !== 4;
}

function goToStep(n) {
  state.step = n;
  setError('');
  renderStep();
}

function nextStep() {
  if (!validateStep(state.step, true)) return;
  if (state.step < 4) goToStep(state.step + 1);
}

function prevStep() {
  if (state.step > 1) goToStep(state.step - 1);
}

function renderFileResult(type, result, file) {
  var container = el(type + '-result');
  if (!container) return;
  var html = '';
  if (result.valid) {
    html += '<div class="ok">✅ Файл прошёл проверку</div>';
  } else {
    html += '<div class="bad">❌ Обнаружены ошибки:</div><ul>';
    result.errors.forEach(function (e) {
      html += '<li>' + e + '</li>';
    });
    html += '</ul>';
  }

  if (file && file.type && file.type.indexOf('image/') === 0) {
    var url = URL.createObjectURL(file);
    html += '<img src="' + url + '" alt="Превью" class="doc-preview" />';
  } else if (file) {
    html += '<div class="file-name">📄 ' + file.name + '</div>';
  }

  container.innerHTML = html;
}

async function onRequiredFileChange(type, input) {
  var file = input.files && input.files[0] ? input.files[0] : null;
  if (!file) {
    state.uploadedFiles[type] = null;
    renderFileResult(type, { valid: false, errors: ['Файл не выбран.'] }, null);
    updateNavButtons();
    return;
  }

  if (file.type.indexOf('image/') === 0) {
    var r = await validatePhoto(file);
    renderFileResult(type, r, file);
    state.uploadedFiles[type] = r.valid ? file : null;
  } else if (file.type === 'application/pdf' && type === 'passport_scan') {
    state.uploadedFiles[type] = file;
    renderFileResult(type, { valid: true, errors: [] }, file);
  } else {
    state.uploadedFiles[type] = null;
    renderFileResult(type, { valid: false, errors: ['Допустимы изображения, а для скана паспорта также PDF.'] }, file);
  }
  updateNavButtons();
}

async function onOtherFilesChange(input) {
  var files = Array.prototype.slice.call(input.files || []);
  state.uploadedFiles.other = [];
  var wrap = el('other-result');
  if (!files.length) {
    wrap.innerHTML = '<div class="hint">Дополнительные файлы не выбраны.</div>';
    updateNavButtons();
    return;
  }
  var parts = [];
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    var ok = true;
    var msg = '✅ Файл добавлен';
    if (f.type.indexOf('image/') === 0) {
      var r = await validatePhoto(f);
      ok = r.valid;
      msg = ok ? '✅ Изображение прошло проверку' : '❌ ' + r.errors.join(' ');
    }
    if (ok) state.uploadedFiles.other.push(f);
    parts.push('<div class="' + (ok ? 'ok' : 'bad') + '">' + f.name + ': ' + msg + '</div>');
  }
  wrap.innerHTML = parts.join('');
}

function renderReview() {
  collectFormData();
  var summary = el('review-summary');
  var docs = el('review-docs');
  if (!summary || !docs) return;
  var c = state.visaCategory || {};
  var f = state.formData;
  summary.innerHTML =
    '<li><strong>Категория визы:</strong> ' +
    (c.name_ru || '—') +
    '</li>' +
    '<li><strong>ФИО:</strong> ' +
    (f.full_name || '—') +
    '</li>' +
    '<li><strong>Дата рождения:</strong> ' +
    (f.date_of_birth || '—') +
    '</li>' +
    '<li><strong>Паспорт:</strong> ' +
    (f.passport_number || '—') +
    '</li>' +
    '<li><strong>Срок паспорта:</strong> ' +
    (f.passport_expiry || '—') +
    '</li>' +
    '<li><strong>Гражданство:</strong> ' +
    (f.nationality || '—') +
    '</li>' +
    '<li><strong>Телефон:</strong> ' +
    (f.phone || '—') +
    '</li>' +
    '<li><strong>Email:</strong> ' +
    (f.email || '—') +
    '</li>' +
    '<li><strong>Цель визита:</strong> ' +
    (f.purpose_of_visit || '—') +
    '</li>' +
    '<li><strong>Въезд / выезд:</strong> ' +
    (f.entry_date || '—') +
    ' / ' +
    (f.exit_date || '—') +
    '</li>' +
    '<li><strong>Дополнительно:</strong> ' +
    (f.additional_info || '—') +
    '</li>';

  docs.innerHTML =
    '<li>passport_scan: ' +
    (state.uploadedFiles.passport_scan ? state.uploadedFiles.passport_scan.name : 'не загружен') +
    '</li>' +
    '<li>portrait_photo: ' +
    (state.uploadedFiles.portrait_photo ? state.uploadedFiles.portrait_photo.name : 'не загружен') +
    '</li>' +
    '<li>other: ' +
    (state.uploadedFiles.other.length
      ? state.uploadedFiles.other.map(function (x) { return x.name; }).join(', ')
      : 'нет') +
    '</li>';
}

async function loadCategories() {
  if (typeof apiRequest !== 'function') {
    console.warn('[application] apiRequest is not defined');
    return;
  }

  var res = await apiRequest('GET', '/api/visa-categories');
  if (!res.ok || !res.data || !res.data.data || !Array.isArray(res.data.data.categories)) {
    setError('Не удалось загрузить категории виз. Используются данные по умолчанию.');
    if (!state.categories || !state.categories.length) {
      state.categories = FALLBACK_CATEGORIES;
    }
    return;
  }

  var categories = res.data.data.categories || [];
  if (!categories.length) {
    console.warn('[application] received empty categories list from server, using fallback data');
    state.categories = FALLBACK_CATEGORIES;
    return;
  }

  state.categories = categories.map(function (c) {
    return {
      id: c.id,
      name_ru: c.name_ru || c.name || ('Категория #' + c.id),
      price_usd: c.price_usd || 0,
      price_kgs: c.price_kgs || 0,
      processing:
        (c.processing_days_min || '?') +
        '–' +
        (c.processing_days_max || '?') +
        ' дней',
    };
  });
}

function makeDocFormData(file, docType) {
  var fd = new FormData();
  fd.append('file', file);
  fd.append('document_type', docType);
  return fd;
}

async function submitApplication() {
  if (!validateStep(1, true) || !validateStep(2, true) || !validateStep(3, true)) return;
  collectFormData();
  setError('');
  setLoading(true, 'Отправляем заявку...');
  el('btn-submit').disabled = true;

  try {
    var payload = {
      visa_category_id: state.visaCategory.id,
      full_name: state.formData.full_name,
      date_of_birth: state.formData.date_of_birth,
      passport_number: state.formData.passport_number,
      passport_expiry: state.formData.passport_expiry,
      nationality: state.formData.nationality,
      phone: state.formData.phone,
      email: state.formData.email,
      purpose_of_visit: state.formData.purpose_of_visit,
      entry_date: state.formData.entry_date,
      exit_date: state.formData.exit_date,
      additional_info: state.formData.additional_info || null,
    };

    var createRes = await createApplication(payload);
    if (!createRes.ok || !createRes.data || !createRes.data.success) {
      throw new Error((createRes.data && createRes.data.message) || 'Не удалось создать заявку.');
    }
    var app = createRes.data.data && createRes.data.data.application;
    if (!app || !app.id) throw new Error('Сервер не вернул ID заявки.');

    setLoading(true, 'Загружаем документы...');

    var reqUploads = [
      { file: state.uploadedFiles.passport_scan, type: 'passport_scan' },
      { file: state.uploadedFiles.portrait_photo, type: 'portrait_photo' },
    ];
    for (var i = 0; i < reqUploads.length; i++) {
      var u = reqUploads[i];
      var ur = await uploadDocument(app.id, makeDocFormData(u.file, u.type));
      if (!ur.ok || !ur.data || !ur.data.success) {
        throw new Error((ur.data && ur.data.message) || 'Ошибка загрузки обязательных документов.');
      }
    }
    for (var j = 0; j < state.uploadedFiles.other.length; j++) {
      var of = state.uploadedFiles.other[j];
      var or = await uploadDocument(app.id, makeDocFormData(of, 'other'));
      if (!or.ok || !or.data || !or.data.success) {
        throw new Error((or.data && or.data.message) || 'Ошибка загрузки дополнительного документа.');
      }
    }

    window.location.href = 'application-status.html?id=' + encodeURIComponent(app.id);
  } catch (err) {
    setError(err.message || 'Произошла ошибка при отправке заявки.');
  } finally {
    setLoading(false);
    el('btn-submit').disabled = false;
  }
}

function bindInputs() {
  ['full_name', 'date_of_birth', 'passport_number', 'passport_expiry', 'nationality', 'phone', 'email', 'purpose_of_visit', 'entry_date', 'exit_date', 'additional_info'].forEach(
    function (id) {
      var node = el(id);
      if (!node) return;
      node.addEventListener('input', function () {
        if (state.step === 2) updateNavButtons();
      });
      node.addEventListener('change', function () {
        if (state.step === 2) updateNavButtons();
      });
    }
  );

  el('passport_scan').addEventListener('change', function (e) {
    onRequiredFileChange('passport_scan', e.target);
  });
  el('portrait_photo').addEventListener('change', function (e) {
    onRequiredFileChange('portrait_photo', e.target);
  });
  el('other_docs').addEventListener('change', function (e) {
    onOtherFilesChange(e.target);
  });

  el('btn-next').addEventListener('click', nextStep);
  el('btn-prev').addEventListener('click', prevStep);
  el('btn-submit').addEventListener('click', submitApplication);
}

document.addEventListener('DOMContentLoaded', async function () {
  var hangTimer = null;
  try {
    setLoading(true, 'Проверяем авторизацию...');
    hangTimer = setTimeout(function () {
      var overlay = el('global-spinner');
      if (overlay && !overlay.hidden) {
        console.warn('[application] loading timeout reached');
        setError('Загрузка затянулась. Обновите страницу или попробуйте позже.');
        setLoading(false);
      }
    }, 12000);

    var session = await requireAuth();
    if (!session) {
      setLoading(false);
      return;
    }

    if (window.initSupabase) window.initSupabase();
    var user = await getCurrentUser();
    fillProfileDefaults(user);

    bindInputs();
    setLoading(true, 'Загружаем категории виз...');
    await loadCategories();
    renderCategoryCards();
    renderStep();
  } catch (err) {
    console.error('[application] init failed:', err);
    setError('Ошибка загрузки страницы. Обновите страницу или повторите позже.');
  } finally {
    if (hangTimer) clearTimeout(hangTimer);
    setLoading(false);
  }
});
