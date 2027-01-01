(() => {
  if (document.querySelector('meta[name="vector-api"]')) return;
  const badge = document.querySelector('.vector-prototype-badge');
  const note = document.getElementById('period-note');
  const loading = document.querySelector('.report-loading');
  if (location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    document.documentElement.dataset.vectorExample = '';
    badge.textContent = 'Research Prototype · Demo data';
    note.textContent = 'Period preview only. Sample reports have no dates, so counts include all periods.';
    document.querySelector('.period-preview').hidden = false;
    document.querySelector('.field-checklist').hidden = false;
    document.querySelector('.vector-form-preview').hidden = false;
    document.querySelectorAll('a[href="#submit-observation"]').forEach(a => a.textContent = 'Form preview');
    document.querySelector('#vector-dashboard p.vector-demo-note:not(#map-unavailable)').textContent =
      'Sample reports from nine cities. These counts do not represent surveillance findings or disease risk.';
    loading.remove();
    return;
  }

  function unavailable() {
    badge.textContent = 'Reports unavailable';
    note.textContent = 'Reports unavailable. Reload to try again.';
    loading.textContent = 'Report form unavailable. Reload to try again.';
    loading.classList.add('report-error');
  }
  if (location.origin !== 'https://muhfakhruddin.github.io' ||
      location.pathname !== '/bromo/vector-web.html' || typeof indonesia === 'undefined') {
    unavailable();
    return;
  }
  const meta = document.createElement('meta');
  meta.name = 'vector-api';
  meta.content = 'https://edzansecbaipcmdstupo.supabase.co/functions/v1/vector-api';
  const intake = document.querySelector('meta[name="vector-intake"]');
  if (intake) {
    meta.dataset.intake = intake.content;
    meta.dataset.sitekey = intake.dataset.sitekey;
  }
  document.head.append(meta);
  document.addEventListener('DOMContentLoaded', () => import('./workspace.js').catch(unavailable), {once:true});
})();
