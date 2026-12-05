const progressView = (() => {
  const views = ['Overview', 'Trends', 'History'];
  let selected = 'Overview';
  const dateFormat = new Intl.DateTimeFormat(undefined, {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});

  function latestReadings(rows) {
    if (!rows.length) return '<p class="muted">Log your first reading to see it here.</p>';
    const cards = [];
    for (const [,key,label,unit] of progressImport.fields) {
      if (key === 'dia') continue;
      const pressure = key === 'sys';
      const row = rows.find(record => pressure ? record.sys || record.dia : record[key]);
      if (!row) continue;
      const value = pressure ? (row.sys ?? '—') + '/' + (row.dia ?? '—') : row[key];
      cards.push(`<div class="reading"><span>${pressure ? 'Blood pressure' : label}</span>
        <strong>${esc(value)} <small>${unit}</small></strong>
        <small>${dateFormat.format(progressCharts.timeOf(row.date))}</small></div>`);
    }
    return `<div class="latest-readings">${cards.join('')}</div>`;
  }

  function history(rows) {
    return `<section><h2>Measurement history</h2>${rows.map(row => {
      const fields = progressImport.fields.filter(([,key]) => row[key] != null);
      const values = fields.map(([,key,label,unit]) => `<li>${label} <strong>${esc(row[key])} ${unit}</strong></li>`);
      return `<details class="reading-history"><summary>${dateFormat.format(progressCharts.timeOf(row.date))}
        <small>${fields.map(([,key,label]) => label).join(' · ')}</small></summary>
        <ul>${values.join('')}</ul><button data-delete="${esc(row.id)}">Delete entry</button></details>`;
    }).join('') || '<p class="muted">Your saved readings will appear here.</p>'}</section>${trainingHistory.weeklyHistory()}`;
  }

  function page() {
    const rows = state.logs.filter(row => Number.isFinite(progressCharts.timeOf(row?.date)))
      .sort((a,b) => b.date.localeCompare(a.date) || b.id-a.id);
    const panel = (view,content) => `<div id="progress-${view}" data-progress-panel="${view}" ${selected === view ? '' : 'hidden'}>${content}</div>`;
    const overview = `<section class="progress-entry"><h2>Add a reading</h2>
      <details id="measurements" name="progress-entry"><summary>Enter a measurement</summary>${measurementForm()}</details>
      ${progressImport.card()}</section>
      <section><h2>Latest readings</h2>${latestReadings(rows)}</section>`;
    return `<div class="progress-page"><h1>Progress</h1><div class="progress-switch" role="group" aria-label="Progress views">
      ${views.map(view => `<button data-progress-view="${view}" aria-controls="progress-${view}" aria-pressed="${selected === view}">${view}</button>`).join('')}
      </div>${panel('Overview',overview)}${panel('Trends',progressCharts.render())}${panel('History',history(rows))}
      <section><details><summary>Backup &amp; privacy</summary><p>Your log is stored in this browser. Export a backup before clearing browser data or moving to another device.</p>
      <button id="export">Export backup</button><label>Restore backup<input type="file" id="restore" accept="application/json"></label></details></section></div>`;
  }

  function select(view) {
    if (!views.includes(view)) return;
    selected = view;
    document.querySelectorAll('[data-progress-view]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.progressView === view)));
    document.querySelectorAll('[data-progress-panel]').forEach(panel => { panel.hidden = panel.dataset.progressPanel !== view; });
  }

  return {page, select};
})();
