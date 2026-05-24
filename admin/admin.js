var STATUS_LABELS = {
  submitted: 'Заявка отправлена',
  documents_review: 'Документы проверяются',
  sent_to_bishkek: 'Отправлена в Бишкек',
  visa_processing: 'Виза готовится',
  visa_ready: 'Виза готова',
};

var STATUS_BADGE = {
  submitted: 'status-submitted',
  documents_review: 'status-documents_review',
  sent_to_bishkek: 'status-sent_to_bishkek',
  visa_processing: 'status-visa_processing',
  visa_ready: 'status-visa_ready',
};

var APP_STATE = {
  currentPage: 1,
  limit: 10,
  totalPages: 1,
};

function qs(name) {
  return new URLSearchParams(window.location.search).get(name);
}

function fmtDate(v) {
  if (!v) return '—';
  try {
    return new Date(v).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch (e) {
    return v;
  }
}

function statusBadge(status) {
  var cls = STATUS_BADGE[status] || 'status-submitted';
  var text = STATUS_LABELS[status] || status;
  return '<span class="status-badge ' + cls + '">' + text + '</span>';
}

function setMessage(id, text, isError) {
  var el = document.getElementById(id);
  if (!el) return;
  el.className = isError ? 'error' : 'ok';
  el.textContent = text;
  el.hidden = !text;
}

async function checkAdminAuth() {
  initSupabase();
  var session = await requireAuth();
  if (!session) return false;

  var me = await apiRequest('GET', '/api/auth/me');
  var profile = me.data && me.data.data ? me.data.data.profile : null;
  if (!me.ok || !me.data || !me.data.success || !profile || profile.is_admin !== true) {
    window.location.href = '/login.html';
    return false;
  }

  var userName = profile.full_name || profile.email || 'Администратор';
  var holder = document.getElementById('admin-user');
  if (holder) holder.textContent = userName;
  return true;
}

async function loadStats() {
  var statsRes = await apiRequest('GET', '/api/admin/stats');
  if (!statsRes.ok || !statsRes.data || !statsRes.data.success) {
    throw new Error((statsRes.data && statsRes.data.message) || 'Не удалось загрузить статистику.');
  }
  var s = statsRes.data.data || {};
  if (document.getElementById('stat-total')) document.getElementById('stat-total').textContent = String(s.total || 0);
  if (document.getElementById('stat-today')) document.getElementById('stat-today').textContent = String(s.new_today || 0);
  if (document.getElementById('stat-review')) document.getElementById('stat-review').textContent = String(s.by_status && s.by_status.documents_review || 0);
  if (document.getElementById('stat-ready')) document.getElementById('stat-ready').textContent = String(s.by_status && s.by_status.visa_ready || 0);

  var recentRes = await apiRequest('GET', '/api/admin/applications?page=1&limit=10');
  if (!recentRes.ok || !recentRes.data || !recentRes.data.success) return;
  var rows = (recentRes.data.data && recentRes.data.data.applications) || [];
  var tbody = document.getElementById('recent-apps');
  if (!tbody) return;
  tbody.innerHTML = rows
    .map(function (a) {
      return (
        '<tr>' +
        '<td>' + fmtDate(a.created_at) + '</td>' +
        '<td>' + (a.full_name || '—') + '</td>' +
        '<td>' + statusBadge(a.status) + '</td>' +
        '<td><a class="btn" href="application-detail.html?id=' + encodeURIComponent(a.id) + '">Открыть</a></td>' +
        '</tr>'
      );
    })
    .join('');
}

async function loadApplications(page) {
  APP_STATE.currentPage = page || APP_STATE.currentPage;
  var status = document.getElementById('filter-status') ? document.getElementById('filter-status').value : '';
  var search = document.getElementById('search-text') ? document.getElementById('search-text').value.trim() : '';
  var q = new URLSearchParams();
  q.set('page', String(APP_STATE.currentPage));
  q.set('limit', String(APP_STATE.limit));
  if (status) q.set('status', status);
  if (search) q.set('search', search);

  var res = await apiRequest('GET', '/api/admin/applications?' + q.toString());
  if (!res.ok || !res.data || !res.data.success) {
    throw new Error((res.data && res.data.message) || 'Не удалось загрузить список заявок.');
  }
  var payload = res.data.data || {};
  var rows = payload.applications || [];
  var pg = payload.pagination || { page: 1, total_pages: 1 };
  APP_STATE.totalPages = pg.total_pages || 1;
  APP_STATE.currentPage = pg.page || 1;

  var tbody = document.getElementById('apps-body');
  if (tbody) {
    tbody.innerHTML = rows
      .map(function (a) {
        return (
          '<tr>' +
          '<td>' + fmtDate(a.created_at) + '</td>' +
          '<td>' + (a.full_name || '—') + '</td>' +
          '<td>Категория №' + (a.visa_category_id == null ? '—' : a.visa_category_id) + '</td>' +
          '<td>' + statusBadge(a.status) + '</td>' +
          '<td><a class="btn" href="application-detail.html?id=' + encodeURIComponent(a.id) + '">Открыть</a></td>' +
          '</tr>'
        );
      })
      .join('');
  }

  var pageText = document.getElementById('page-text');
  if (pageText) pageText.textContent = 'Страница ' + APP_STATE.currentPage + ' из ' + APP_STATE.totalPages;
  var prev = document.getElementById('page-prev');
  var next = document.getElementById('page-next');
  if (prev) prev.disabled = APP_STATE.currentPage <= 1;
  if (next) next.disabled = APP_STATE.currentPage >= APP_STATE.totalPages;
}

async function updateStatus(applicationId, status) {
  return apiRequest('PUT', '/api/admin/applications/' + encodeURIComponent(applicationId) + '/status', { status: status });
}

async function uploadVisa(applicationId, file) {
  var fd = new FormData();
  fd.append('file', file);
  return apiRequest('POST', '/api/admin/applications/' + encodeURIComponent(applicationId) + '/visa', fd, true);
}

async function loadApplicationDetail() {
  var appId = qs('id');
  if (!appId) throw new Error('Не передан идентификатор заявки.');

  var res = await apiRequest('GET', '/api/admin/applications/' + encodeURIComponent(appId));
  if (!res.ok || !res.data || !res.data.success) {
    throw new Error((res.data && res.data.message) || 'Не удалось загрузить заявку.');
  }

  var data = res.data.data || {};
  var app = data.application || {};
  var docs = data.documents || [];
  var history = data.status_history || [];

  var details = document.getElementById('app-details');
  if (details) {
    details.innerHTML =
      '<div class="row"><div class="k">ID заявки</div><div class="v">' + (app.id || '—') + '</div></div>' +
      '<div class="row"><div class="k">Клиент</div><div class="v">' + (app.full_name || '—') + '</div></div>' +
      '<div class="row"><div class="k">Email</div><div class="v">' + (app.email || '—') + '</div></div>' +
      '<div class="row"><div class="k">Телефон</div><div class="v">' + (app.phone || '—') + '</div></div>' +
      '<div class="row"><div class="k">Паспорт</div><div class="v">' + (app.passport_number || '—') + '</div></div>' +
      '<div class="row"><div class="k">Статус</div><div class="v">' + statusBadge(app.status) + '</div></div>';
  }

  var statusSelect = document.getElementById('status-select');
  if (statusSelect) statusSelect.value = app.status || 'submitted';

  var docsWrap = document.getElementById('docs-grid');
  if (docsWrap) {
    docsWrap.innerHTML = docs
      .map(function (d) {
        var isImg = d.file_url && (d.file_url.indexOf('.jpg') !== -1 || d.file_url.indexOf('.jpeg') !== -1 || d.file_url.indexOf('.png') !== -1 || d.file_url.indexOf('.webp') !== -1);
        var preview = isImg
          ? '<a href="' + d.file_url + '" target="_blank" rel="noopener"><img src="' + d.file_url + '" alt="Документ"></a>'
          : '<a href="' + d.file_url + '" target="_blank" rel="noopener"><img src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'300\' height=\'180\'%3E%3Crect width=\'100%25\' height=\'100%25\' fill=\'%23f3f4f6\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dominant-baseline=\'middle\' fill=\'%236b7280\' font-size=\'18\' font-family=\'Arial\'%3EPDF%3C/text%3E%3C/svg%3E" alt="PDF"></a>';
        return (
          '<div class="doc-card">' +
          preview +
          '<div class="meta"><div><strong>' + (d.document_type || 'Документ') + '</strong></div>' +
          '<a href="' + d.file_url + '" target="_blank" rel="noopener">Открыть в полном размере</a></div></div>'
        );
      })
      .join('');
  }

  var histBody = document.getElementById('history-body');
  if (histBody) {
    histBody.innerHTML = history
      .map(function (h) {
        return '<tr><td>' + fmtDate(h.changed_at) + '</td><td>' + (h.old_status || '—') + '</td><td>' + (h.new_status || '—') + '</td><td>' + (h.note || '—') + '</td></tr>';
      })
      .join('');
  }

  var visaSection = document.getElementById('visa-upload-section');
  if (visaSection) visaSection.hidden = app.status !== 'visa_processing';

  return app;
}

function setupSidebar() {
  var side = document.getElementById('sidebar');
  var overlay = document.getElementById('overlay');
  var btn = document.getElementById('menu-btn');
  if (!btn || !side) return;
  btn.addEventListener('click', function () {
    var open = side.classList.toggle('is-open');
    document.body.classList.toggle('sidebar-open', open);
  });
  if (overlay) {
    overlay.addEventListener('click', function () {
      side.classList.remove('is-open');
      document.body.classList.remove('sidebar-open');
    });
  }
}

async function initDashboardPage() {
  await loadStats();
}

async function initApplicationsPage() {
  document.getElementById('filter-status').addEventListener('change', function () {
    loadApplications(1).catch(function (e) { setMessage('apps-msg', e.message, true); });
  });
  document.getElementById('search-btn').addEventListener('click', function () {
    loadApplications(1).catch(function (e) { setMessage('apps-msg', e.message, true); });
  });
  document.getElementById('page-prev').addEventListener('click', function () {
    if (APP_STATE.currentPage > 1) loadApplications(APP_STATE.currentPage - 1).catch(function (e) { setMessage('apps-msg', e.message, true); });
  });
  document.getElementById('page-next').addEventListener('click', function () {
    if (APP_STATE.currentPage < APP_STATE.totalPages) loadApplications(APP_STATE.currentPage + 1).catch(function (e) { setMessage('apps-msg', e.message, true); });
  });
  await loadApplications(1);
}

async function initDetailPage() {
  var app = await loadApplicationDetail();
  var appId = app.id;

  document.getElementById('save-status-btn').addEventListener('click', async function () {
    var status = document.getElementById('status-select').value;
    var res = await updateStatus(appId, status);
    if (!res.ok || !res.data || !res.data.success) {
      setMessage('detail-msg', (res.data && res.data.message) || 'Не удалось обновить статус.', true);
      return;
    }
    setMessage('detail-msg', 'Статус обновлён.', false);
    await loadApplicationDetail();
  });

  document.getElementById('upload-visa-btn').addEventListener('click', async function () {
    var input = document.getElementById('visa-file');
    var file = input.files && input.files[0] ? input.files[0] : null;
    if (!file) {
      setMessage('detail-msg', 'Выберите PDF-файл визы.', true);
      return;
    }
    if (file.type !== 'application/pdf') {
      setMessage('detail-msg', 'Допускается только PDF-файл.', true);
      return;
    }
    var res = await uploadVisa(appId, file);
    if (!res.ok || !res.data || !res.data.success) {
      setMessage('detail-msg', (res.data && res.data.message) || 'Не удалось загрузить визу.', true);
      return;
    }
    setMessage('detail-msg', 'Виза загружена.', false);
    input.value = '';
    await loadApplicationDetail();
  });
}

document.addEventListener('DOMContentLoaded', async function () {
  try {
    setupSidebar();
    var ok = await checkAdminAuth();
    if (!ok) return;
    document.getElementById('btn-logout').addEventListener('click', function () {
      logout();
    });

    var page = document.body.dataset.page;
    if (page === 'dashboard') await initDashboardPage();
    if (page === 'applications') await initApplicationsPage();
    if (page === 'application-detail') await initDetailPage();
  } catch (e) {
    var messageEl = document.getElementById('global-message');
    if (messageEl) {
      messageEl.hidden = false;
      messageEl.className = 'error';
      messageEl.textContent = e.message || 'Ошибка загрузки страницы.';
    }
  }
});

window.checkAdminAuth = checkAdminAuth;
window.loadStats = loadStats;
window.loadApplications = loadApplications;
window.updateStatus = updateStatus;
window.uploadVisa = uploadVisa;
