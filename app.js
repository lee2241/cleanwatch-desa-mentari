/* CleanWatch is a browser-local field prototype. No reports leave this device. */
(() => {
  'use strict';

  const STORAGE_KEY = 'cleanwatch-desa-mentari-v1';
  const STARTER_SITES = [
    { id: 'starter-1', name: 'Site 1 · Communal bin point' },
    { id: 'starter-2', name: 'Site 2 · Pedestrian walkway' },
    { id: 'starter-3', name: 'Site 3 · Communal bin point' }
  ];
  const SEVERITY = ['Clean', 'Trace', 'Light', 'Moderate', 'Heavy'];
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dateLabel = value => { const d = new Date(`${value}T12:00:00`); return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(d); };
  const defaultState = () => ({ version: 1, sites: STARTER_SITES.map(site => ({ ...site })), observations: [], reports: [] });
  let state = load();
  let toastTimer;

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.sites) && Array.isArray(saved.observations) && Array.isArray(saved.reports)) return saved;
    } catch (error) { console.warn('CleanWatch storage unavailable', error); }
    return defaultState();
  }

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
    catch (error) { console.warn('CleanWatch could not save', error); toast('Could not save in this browser. Export a backup.'); return false; }
  }

  function toast(message) {
    const el = $('#toast'); el.textContent = message; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
  }

  function siteName(siteId) { return state.sites.find(site => site.id === siteId)?.name || 'Unknown site'; }

  function navigate(view) {
    if (!['overview', 'observe', 'report', 'records'].includes(view)) view = 'overview';
    $$('.view').forEach(section => { const active = section.id === view; section.hidden = !active; section.classList.toggle('is-active', active); });
    $$('.nav-link').forEach(button => { const active = button.dataset.view === view; button.classList.toggle('is-active', active); active ? button.setAttribute('aria-current', 'page') : button.removeAttribute('aria-current'); });
    $('#current-section').textContent = ({ overview: 'Overview', observe: 'New observation', report: 'Report litter', records: 'Records & sites' })[view];
    if (location.hash !== `#${view}`) history.replaceState(null, '', `${location.pathname}${location.search}#${view}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderSiteSelectors() {
    for (const selector of ['#observation-site', '#report-site']) {
      const element = $(selector), previous = element.value;
      element.innerHTML = '<option value="">Select a site</option>' + state.sites.map(site => `<option value="${safe(site.id)}">${safe(site.name)}</option>`).join('');
      if (state.sites.some(site => site.id === previous)) element.value = previous;
    }
  }

  function renderDashboard() {
    const observations = state.observations;
    const monitored = new Set(observations.map(item => item.siteId)).size;
    const average = observations.length ? observations.reduce((sum, item) => sum + Number(item.severity), 0) / observations.length : null;
    $('#metric-observations').textContent = observations.length;
    $('#metric-sites').textContent = monitored;
    $('#metric-severity').textContent = average === null ? '—' : average.toFixed(1);
    $('#metric-reports').textContent = state.reports.filter(report => report.status !== 'resolved').length;

    $('#hotspots').innerHTML = state.sites.length ? state.sites.map(site => {
      const items = observations.filter(item => item.siteId === site.id);
      const latest = items.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
      const score = latest ? Number(latest.severity) : null;
      const status = score === null ? 'No data' : score >= 3 ? 'Attention' : score >= 2 ? 'Watch' : 'Good';
      const level = score === null ? '' : score >= 3 ? 'high' : score >= 2 ? 'mid' : 'low';
      return `<div class="hotspot-row"><div><div class="hotspot-name" title="${safe(site.name)}">${safe(site.name)}</div><div class="hotspot-sub">${items.length} observation${items.length === 1 ? '' : 's'}${latest ? ` · last ${safe(dateLabel(latest.date))}` : ''}</div></div><div class="severity-track" title="${score === null ? 'No observations' : `Severity ${score} of 4`}"><div class="severity-fill ${level}" style="width:${score === null ? 0 : score * 25}%"></div></div><span class="status-tag ${level === 'high' ? 'high' : level === 'mid' ? 'watch' : ''}">${status}</span></div>`;
    }).join('') : '<div class="empty-state">Add a monitoring site to begin.</div>';

    const recent = observations.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
    $('#recent-observations').innerHTML = recent.length ? recent.map(item => `<div class="recent-row"><div><strong>${safe(siteName(item.siteId))}</strong><small>${safe(dateLabel(item.date))}${item.waste.length ? ` · ${safe(item.waste.join(', '))}` : ''}</small></div><span class="score-badge score-${Number(item.severity)}">${Number(item.severity)} · ${SEVERITY[Number(item.severity)]}</span></div>`).join('') : '<div class="empty-state">No visits recorded yet. Add the first observation to start the timeline.</div>';
    renderTrend();
  }

  function weekStart(input) { const d = new Date(input.getFullYear(), input.getMonth(), input.getDate()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
  function renderTrend() {
    const current = weekStart(new Date());
    const weeks = Array.from({ length: 6 }, (_, index) => { const start = new Date(current); start.setDate(start.getDate() - (5 - index) * 7); return start; });
    const bars = weeks.map(start => {
      const end = new Date(start); end.setDate(end.getDate() + 7);
      const entries = state.observations.filter(item => { const date = new Date(`${item.date}T12:00:00`); return date >= start && date < end; });
      const average = entries.length ? entries.reduce((sum, item) => sum + Number(item.severity), 0) / entries.length : 0;
      const label = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(start);
      return `<div class="trend-column" title="Week of ${safe(label)}: ${entries.length ? average.toFixed(1) + ' average severity' : 'no observations'}"><div class="trend-bar ${entries.length ? '' : 'empty'}" style="height:${entries.length ? Math.max(4, average * 25) : 3}%"></div><small>${safe(label)}</small></div>`;
    });
    $('#trend-chart').innerHTML = bars.join('');
    $('#trend-chart').setAttribute('aria-label', state.observations.length ? 'Average severity across the past six weeks. Each bar can be inspected for details.' : 'No observation data yet across the past six weeks.');
  }

  function renderRecords() {
    const sortedObs = state.observations.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    $('#all-observations').innerHTML = sortedObs.length ? `<table class="data-table"><thead><tr><th>Date</th><th>Site</th><th>Severity</th><th>Bin fill</th><th>Waste</th><th>Notes</th></tr></thead><tbody>${sortedObs.map(item => `<tr><td class="nowrap">${safe(dateLabel(item.date))}</td><td>${safe(siteName(item.siteId))}</td><td>${Number(item.severity)} · ${SEVERITY[Number(item.severity)]}</td><td>${item.binFill === null ? '—' : `${Number(item.binFill)}%`}</td><td>${safe(item.waste.join(', ') || '—')}</td><td class="detail">${safe(item.notes || '—')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty-state">No observations yet.</div>';
    const sortedReports = state.reports.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    $('#all-reports').innerHTML = sortedReports.length ? `<table class="data-table"><thead><tr><th>Date</th><th>Site</th><th>Issue</th><th>Description</th><th>Status</th></tr></thead><tbody>${sortedReports.map(item => `<tr><td class="nowrap">${safe(dateLabel(item.date))}</td><td>${safe(siteName(item.siteId))}</td><td>${safe(item.type)}</td><td class="detail">${safe(item.description)}</td><td><button class="status-button" type="button" data-report-toggle="${safe(item.id)}" aria-label="Mark report ${safe(item.status === 'resolved' ? 'open' : 'resolved')}">${item.status === 'resolved' ? 'Resolved' : 'Open'}</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty-state">No reports yet.</div>';
    $('#site-list').innerHTML = state.sites.map((site, index) => `<div class="site-item"><span>${String(index + 1).padStart(2, '0')}</span>${safe(site.name)}</div>`).join('');
  }

  function render() { renderSiteSelectors(); renderDashboard(); renderRecords(); }

  function download(filename, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }
  function exportCsv(kind) {
    const observations = kind === 'observations';
    const headings = observations ? ['ID', 'Date', 'Site', 'Severity', 'Bin fill %', 'Waste types', 'Notes'] : ['ID', 'Date', 'Site', 'Issue type', 'Description', 'Status'];
    const rows = observations ? state.observations.map(item => [item.id, item.date, siteName(item.siteId), item.severity, item.binFill, item.waste.join('; '), item.notes]) : state.reports.map(item => [item.id, item.date, siteName(item.siteId), item.type, item.description, item.status]);
    download(`cleanwatch-${kind}-${today()}.csv`, '\ufeff' + [headings, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    toast(`${observations ? 'Observations' : 'Reports'} CSV downloaded.`);
  }

  function validImported(input) {
    if (!input || !Array.isArray(input.sites) || !Array.isArray(input.observations) || !Array.isArray(input.reports)) throw new Error('This is not a CleanWatch backup.');
    const sites = input.sites.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string').map(item => ({ id: item.id.slice(0, 100), name: item.name.slice(0, 80) }));
    const observations = input.observations.filter(item => item && typeof item.id === 'string' && typeof item.siteId === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isInteger(Number(item.severity)) && Number(item.severity) >= 0 && Number(item.severity) <= 4).map(item => ({ id: item.id.slice(0, 100), siteId: item.siteId.slice(0, 100), date: item.date, severity: Number(item.severity), binFill: item.binFill === null || item.binFill === '' ? null : Math.max(0, Math.min(100, Number(item.binFill) || 0)), waste: Array.isArray(item.waste) ? item.waste.filter(value => typeof value === 'string').slice(0, 10).map(value => value.slice(0, 80)) : [], notes: String(item.notes || '').slice(0, 1000), createdAt: String(item.createdAt || '') }));
    const reports = input.reports.filter(item => item && typeof item.id === 'string' && typeof item.siteId === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)).map(item => ({ id: item.id.slice(0, 100), siteId: item.siteId.slice(0, 100), date: item.date, type: String(item.type || 'Other').slice(0, 80), description: String(item.description || '').slice(0, 1000), status: item.status === 'resolved' ? 'resolved' : 'open', createdAt: String(item.createdAt || '') }));
    return { sites, observations, reports };
  }
  function mergeById(existing, incoming) { const ids = new Set(existing.map(item => item.id)); return [...existing, ...incoming.filter(item => !ids.has(item.id))]; }

  $$('.nav-link').forEach(button => button.addEventListener('click', () => navigate(button.dataset.view)));
  $$('[data-go]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.go)));
  window.addEventListener('hashchange', () => navigate(location.hash.slice(1)));

  $('#observation-form').addEventListener('submit', event => {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    if (!state.sites.some(site => site.id === data.get('siteId'))) return toast('Select a monitoring site.');
    const score = Number(data.get('severity'));
    if (!Number.isInteger(score) || score < 0 || score > 4) return toast('Choose a severity score.');
    const binFill = data.get('binFill') === '' ? null : Number(data.get('binFill'));
    if (binFill !== null && (binFill < 0 || binFill > 100)) return toast('Bin fill must be from 0 to 100%.');
    const entry = { id: id(), siteId: String(data.get('siteId')), date: String(data.get('date')), severity: score, binFill, waste: data.getAll('waste').map(String), notes: String(data.get('notes') || '').trim(), createdAt: new Date().toISOString() };
    state.observations.push(entry); if (!persist()) { state.observations.pop(); return; }
    form.reset(); form.elements.date.value = today(); render(); navigate('overview'); toast('Observation saved on this device.');
  });

  $('#report-form').addEventListener('submit', event => {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    if (!state.sites.some(site => site.id === data.get('siteId'))) return toast('Select a monitoring site.');
    const entry = { id: id(), siteId: String(data.get('siteId')), date: today(), type: String(data.get('type')), description: String(data.get('description')).trim(), status: 'open', createdAt: new Date().toISOString() };
    if (entry.description.length < 5) return toast('Add a short description.');
    state.reports.push(entry); if (!persist()) { state.reports.pop(); return; }
    form.reset(); render(); navigate('overview'); toast('Report saved on this device.');
  });

  $('#site-form').addEventListener('submit', event => {
    event.preventDefault(); const form = event.currentTarget; const name = form.elements.name.value.trim();
    if (!name) return;
    if (state.sites.some(site => site.name.toLowerCase() === name.toLowerCase())) return toast('That site already exists.');
    state.sites.push({ id: id(), name }); if (!persist()) { state.sites.pop(); return; }
    form.reset(); render(); toast('Monitoring site added.');
  });

  $('#all-reports').addEventListener('click', event => {
    const button = event.target.closest('[data-report-toggle]'); if (!button) return;
    const report = state.reports.find(item => item.id === button.dataset.reportToggle); if (!report) return;
    const previous = report.status; report.status = report.status === 'resolved' ? 'open' : 'resolved';
    if (!persist()) { report.status = previous; return; }
    render(); toast(`Report marked ${report.status}.`);
  });
  $('#export-observations').addEventListener('click', () => exportCsv('observations'));
  $('#export-reports').addEventListener('click', () => exportCsv('reports'));
  $('#export-backup').addEventListener('click', () => { download(`cleanwatch-backup-${today()}.json`, JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2), 'application/json'); toast('Backup downloaded.'); });
  $('#import-backup').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    if (file.size > 5_000_000) { toast('Backup is too large (5 MB maximum).'); event.target.value = ''; return; }
    try {
      const imported = validImported(JSON.parse(await file.text())); const previous = state;
      state = { version: 1, sites: mergeById(state.sites, imported.sites), observations: mergeById(state.observations, imported.observations), reports: mergeById(state.reports, imported.reports) };
      if (!persist()) { state = previous; return; }
      render(); toast('Backup merged into this browser.');
    } catch (error) { toast(error.message || 'Could not import this file.'); }
    event.target.value = '';
  });

  $('#observation-form').elements.date.value = today();
  render(); navigate(new URLSearchParams(location.search).has('report') ? 'report' : location.hash.slice(1));
})();
