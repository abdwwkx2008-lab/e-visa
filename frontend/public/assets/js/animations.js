(function () {
  'use strict';

  var animatedSelectors = ['.fade-in', '.slide-left', '.slide-right', '.scale-in'];

  function observeAnimated() {
    var nodes = document.querySelectorAll(animatedSelectors.join(', '));
    if (!nodes.length || !('IntersectionObserver' in window)) {
      nodes.forEach(function (el) {
        el.classList.add('visible');
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );

    nodes.forEach(function (el) {
      observer.observe(el);
    });
  }

  function setupMobileNav() {
    var nav = document.querySelector('.site-nav');
    var toggle = document.querySelector('.nav-toggle');
    if (!nav || !toggle) return;

    toggle.addEventListener('click', function () {
      nav.classList.toggle('is-open');
      var expanded = nav.classList.contains('is-open');
      toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    });

    nav.querySelectorAll('.nav-links a').forEach(function (link) {
      link.addEventListener('click', function () {
        if (window.matchMedia('(max-width: 1023px)').matches) {
          nav.classList.remove('is-open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  function ensureGlobalSpinner() {
    var existing = document.getElementById('app-global-spinner');
    if (existing) return existing;
    var overlay = document.createElement('div');
    overlay.id = 'app-global-spinner';
    overlay.className = 'app-spinner-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="app-spinner-box">' +
      '<div class="app-spinner" aria-hidden="true"></div>' +
      '<div id="app-global-spinner-text">Загрузка...</div>' +
      '</div>';
    document.body.appendChild(overlay);
    return overlay;
  }

  function showLoadingSpinner(text) {
    var overlay = ensureGlobalSpinner();
    var label = document.getElementById('app-global-spinner-text');
    if (label) label.textContent = text || 'Загрузка...';
    overlay.hidden = false;
  }

  function hideLoadingSpinner() {
    var overlay = ensureGlobalSpinner();
    overlay.hidden = true;
  }

  document.addEventListener('DOMContentLoaded', function () {
    observeAnimated();
    setupMobileNav();
    ensureGlobalSpinner();
  });

  window.showLoadingSpinner = showLoadingSpinner;
  window.hideLoadingSpinner = hideLoadingSpinner;
})();
