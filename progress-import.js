const progressImport = (() => {
  const fields = [
    ['weightLb', 'weight', 'Weight', 'lb'],
    ['systolicMmHg', 'sys', 'Systolic', 'mmHg'],
    ['diastolicMmHg', 'dia', 'Diastolic', 'mmHg'],
    ['restingPulseBpm', 'pulse', 'Resting pulse', 'bpm'],
    ['ldlMgDl', 'ldl', 'LDL', 'mg/dL'],
    ['hdlMgDl', 'hdl', 'HDL', 'mg/dL'],
    ['totalCholesterolMgDl', 'chol', 'Total cholesterol', 'mg/dL'],
    ['triglyceridesMgDl', 'tg', 'Triglycerides', 'mg/dL'],
  ];
  const allowed = new Set(['date', ...fields.map(([key]) => key)]);
  function card() {
    return `<details class="food-entry" name="progress-entry"><summary>Import from ChatGPT</summary>
      <p>Send your dated measurements or lab results in your Health20 chat and ask for a Progress import. Paste the reply below.</p>
      <a class="import-chat-link" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a>
      <form id="progress-paste"><label>ChatGPT reply<textarea required maxlength="50000" rows="4" name="reply"></textarea></label>
      <button>Review readings</button></form>
      <p role="status" id="progress-message"></p><div id="progress-preview"></div>
    </details>`;
  }
  function parse(text) {
    const {readings} = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}')+1));
    if (!Array.isArray(readings) || !readings.length || readings.length > 100) throw Error();
    return readings.map(row => {
      if (!row || !Number.isFinite(progressCharts.timeOf(row.date)) || row.date > today ||
          Object.keys(row).some(k => !allowed.has(k))) throw Error();
      const record = {date:row.date};
      for (const [key, column] of fields) {
        const value = row[key];
        if (value == null) continue;
        if (!Number.isFinite(value) || value < 1 || value > Number.MAX_SAFE_INTEGER) throw Error();
        record[column] = value;
      }
      if (Object.keys(record).length === 1) throw Error();
      return record;
    });
  }
  function signature(row) {
    return JSON.stringify([row.date, ...fields.map(([,key]) => row[key] ?? null)]);
  }
  function newReadings(rows) {
    const seen = new Set(state.logs.map(signature));
    return rows.filter(row => {
      const key = signature(row);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function review(form) {
    const panel = document.getElementById('progress-preview');
    const message = document.getElementById('progress-message');
    panel.replaceChildren();
    try {
      const rows = parse(form.elements.reply.value);
      const fresh = newReadings(rows);
      message.textContent = fresh.length + ' new readings. ' + (rows.length-fresh.length) + ' duplicates skipped.';
      if (!fresh.length) return;
      panel.innerHTML = fresh.map(row => `<p><strong>${row.date}</strong><br>${fields.filter(([,key]) => key in row)
        .map(([,key,label,unit]) => `${label} ${row[key]} ${unit}`).join(' · ')}</p>`).join('') +
        '<button type="button" class="primary">Save reviewed readings</button>';
      panel.querySelector('button').onclick = () => {
        const records = newReadings(fresh);
        let id = state.logs.reduce((max,row) => Math.max(max,row.id),Date.now());
        for (const row of records) state.logs.push({...row,id:++id});
        save(); render(); announce(records.length + ' progress readings saved.');
      };
    } catch {
      message.textContent = 'Check the dates, values and units, then paste the full Health20 Progress reply. Expected format: {"readings":[{"date":"YYYY-MM-DD","weightLb":220}]}';
    }
  }
  document.addEventListener('input', event => {
    if (event.target.form?.id === 'progress-paste') {
      document.getElementById('progress-preview').replaceChildren();
      document.getElementById('progress-message').textContent = '';
    }
  });
  document.addEventListener('submit', event => {
    if (event.target.id === 'progress-paste') { event.preventDefault(); review(event.target); }
  });
  return {card, fields};
})();
