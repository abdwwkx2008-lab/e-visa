/**
 * E-Visa — обращения к REST API бэкенда
 */
// Resolve API base URL: use localhost:3000 for local dev (live-server/file),
// otherwise use relative path so production works when frontend and backend share domain.
const API_BASE_URL = (function () {
  try {
    if (typeof window === 'undefined') return '';
    if (window.location.protocol === 'file:') return 'http://localhost:3000';
    var host = window.location.hostname || '';
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
      return 'http://localhost:3000';
    }
    return '';
  } catch (e) {
    return '';
  }
})();

var REQUEST_TIMEOUT_MS = 6000;

function fetchWithTimeout(url, opts, timeoutMs) {
  var controller = new AbortController();
  var signal = controller.signal;
  var timer = setTimeout(function () {
    controller.abort();
  }, timeoutMs);

  var finalOpts = Object.assign({}, opts, { signal: signal });
  return fetch(url, finalOpts).finally(function () {
    clearTimeout(timer);
  });
}

async function apiRequest(method, endpoint, body, isFormData) {
  var url = API_BASE_URL + endpoint;
  var headers = {};

  if (typeof initSupabase === 'function') {
    var client = initSupabase();
    if (client) {
      var sr = await client.auth.getSession();
      var session = sr.data && sr.data.session ? sr.data.session : null;
      if (session && session.access_token) {
        headers['Authorization'] = 'Bearer ' + session.access_token;
      }
    }
  }

  var opts = { method: method, headers: headers, cache: 'no-store' };

  if (body !== undefined && body !== null) {
    if (isFormData === true || (typeof FormData !== 'undefined' && body instanceof FormData)) {
      opts.body = body;
    } else {
      headers['Content-Type'] = 'application/json';
      opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
  }

  try {
    var res = await fetchWithTimeout(url, opts, REQUEST_TIMEOUT_MS);
    var json = null;
    try {
      json = await res.json();
    } catch (parseErr) {
      json = null;
    }
    return {
      ok: res.ok,
      status: res.status,
      data: json,
    };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      data: null,
      networkError: true,
      errorMessage:
        e.name === 'AbortError'
          ? 'Запрос к серверу занял слишком много времени. Попробуйте снова.'
          : e.message || 'Сеть недоступна',
    };
  }
}

async function getApplications() {
  return apiRequest('GET', '/api/applications');
}

async function createApplication(data) {
  return apiRequest('POST', '/api/applications', data);
}

async function getApplication(id) {
  return apiRequest('GET', '/api/applications/' + encodeURIComponent(id));
}

async function uploadDocument(applicationId, formData) {
  return apiRequest(
    'POST',
    '/api/upload/document/' + encodeURIComponent(applicationId),
    formData,
    true
  );
}

window.BASE_URL = API_BASE_URL;
window.apiRequest = apiRequest;
window.getApplications = getApplications;
window.createApplication = createApplication;
window.getApplication = getApplication;
window.uploadDocument = uploadDocument;
