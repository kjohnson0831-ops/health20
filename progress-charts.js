const progressCharts = (() => {
  const dayLength = 86400000;
  const weightGoal = 200;
  const formatDate = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
  const formatShortDate = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', timeZone:'UTC'});
  const formatValue = new Intl.NumberFormat('en-US', {maximumFractionDigits:1});
  const fields = ['weight', 'sys', 'dia', 'ldl', 'hdl', 'chol', 'tg'];
  const colors = ['#8ee0a6', '#94d7ff', '#f2ca82', '#eaaef7'];

  function timeOf(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    const ms = Date.parse(date + 'T00:00:00Z');
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === date ? ms : NaN;
  }

  function average(values) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  }

  function groupReadings(logs) {
    const grouped = new Map();
    for (const entry of [...logs].sort((a,b) => Number(a?.id) - Number(b?.id))) {
      const time = timeOf(entry?.date);
      if (!Number.isFinite(time)) continue;
      if (!grouped.has(time)) grouped.set(time, {});
      const readings = grouped.get(time);
      for (const key of fields) {
        const value = entry[key];
        if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER) continue;
        (readings[key] ??= []).push(value);
      }
    }
    return [...grouped].sort(([a],[b]) => a-b).map(([time, values]) => ({time, values}));
  }

  function seriesData(logs) {
    const daily = groupReadings(logs);
    const weekly = new Map();
    for (const {time, values} of daily) {
      if (!values.weight) continue;
      const monday = time - ((new Date(time).getUTCDay()+6)%7)*dayLength;
      if (!weekly.has(monday)) weekly.set(monday, []);
      weekly.get(monday).push(average(values.weight));
    }
    const weight = [...weekly].map(([time, readings]) => ({time, weight:average(readings)})).slice(-12);
    const bp = daily.filter(({values}) => values.sys || values.dia)
      .map(({time,values}) => ({time, sys:average(values.sys ?? []), dia:average(values.dia ?? [])})).slice(-14);
    const lipidKeys = ['ldl','hdl','chol','tg'];
    const lipids = daily.filter(({values}) => lipidKeys.some(key => values[key]))
      .map(({time, values}) => ({time, ...Object.fromEntries(lipidKeys.map(key => [key, values[key]?.at(-1) ?? null]))})).slice(-10);
    return {weight, bp, lipids};
  }

  function chart({title, unit, rows, series, note, goal}) {
    const legend = series.map(([key, label], i) => rows.some(row => row[key] !== null && row[key] !== undefined)
      ? `<span><i style="background:${colors[i]}" aria-hidden="true"></i>${label}</span>` : '').join('');
    const header = `<h3>${title}</h3><p class="muted">${note}</p>`;
    if (!rows.length) return `<div class="trend-panel">${header}<p>No readings yet.</p></div>`;
    const left=53, right=334, top=20, bottom=142;
    const start=rows[0].time, end=rows.at(-1).time;
    const values = rows.flatMap(row => series.map(([key]) => row[key])).filter(Number.isFinite);
    if (goal !== undefined) values.push(goal);
    const low=Math.min(...values), high=Math.max(...values), padding=Math.max(2,(high-low)*0.08);
    const roughStep=(high-low+2*padding)/3;
    const base=10**Math.floor(Math.log10(roughStep));
    const step=([1,2,5,10].find(value => value*base>=roughStep) ?? 10)*base;
    const first=Math.max(0,Math.floor((low-padding)/step)*step);
    const last=Math.ceil((high+padding)/step)*step;
    const x=t=>start===end?(left+right)/2:left+(t-start)/(end-start)*(right-left);
    const y=v=>bottom-(v-first)/(last-first)*(bottom-top);
    let grid='';
    for(let i=0;i<10;i++){
      const v=first+i*step;
      if (v>last+step/10) break;
      grid += `<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" class="trend-grid"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end">${formatValue.format(v)}</text>`;
    }
    const graph = series.map(([key], i) => {
      const points=rows.filter(row=>Number.isFinite(row[key])).map(row=>[x(row.time),y(row[key])]);
      return `<polyline points="${points.map(point=>point.join(',')).join(' ')}" fill="none" stroke="${colors[i]}" stroke-width="2"/>` +
        points.map(([px,py])=>`<circle cx="${px}" cy="${py}" r="3" fill="${colors[i]}"/>`).join('');
    }).join('');
    const reference = goal === undefined ? '' : `<line x1="${left}" y1="${y(goal)}" x2="${right}" y2="${y(goal)}" stroke="#b6c6bb" stroke-dasharray="4 5"/>`;
    const dates = start===end ? `<text x="${x(start)}" y="167" text-anchor="middle">${formatShortDate.format(start)}</text>`
      : `<text x="${left}" y="167">${formatShortDate.format(start)}</text><text x="${right}" y="167" text-anchor="end">${formatShortDate.format(end)}</text>`;
    const readings = [...rows].reverse().map(row => `<tr><th scope="row">${formatDate.format(row.time)}</th>${series.map(([key]) => `<td>${Number.isFinite(row[key]) ? formatValue.format(row[key]) : '—'}</td>`).join('')}</tr>`).join('');
    return `<div class="trend-panel">${header}
      <div class="trend-legend">${legend}${goal === undefined ? '' : `<span>Dashed line: ${goal} ${unit} goal</span>`}</div>
      <svg class="trend-chart" viewBox="0 0 350 180" aria-hidden="true" focusable="false">${grid}${reference}${graph}${dates}</svg>
      <details class="meal-portions"><summary>View readings (${unit})</summary>
        <div class="trend-readings"><table><thead><tr><th scope="col">Date</th>${series.map(([,label])=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${readings}</tbody></table></div>
      </details></div>`;
  }

  function render() {
    const {weight,bp,lipids} = seriesData(state.logs);
    return `<section id="progress-trends"><h2>Trends</h2>
      ${chart({title:'Weekly average weight',unit:'lbs',rows:weight,series:[['weight','Weight']],note:'Average of your recorded days in each week. Shows up to 12 weeks with entries.',goal:weightGoal})}
      ${chart({title:'Blood pressure',unit:'mmHg',rows:bp,series:[['sys','Systolic'],['dia','Diastolic']],note:'Daily averages from up to 14 dates with readings.'})}
      ${chart({title:'Cholesterol and triglycerides',unit:'mg/dL',rows:lipids,series:[['ldl','LDL'],['hdl','HDL'],['chol','Total'],['tg','Triglycerides']],note:'Latest value for each measure by lab date. Shows up to 10 dates.'})}
    </section>`;
  }

  return {timeOf, render, seriesData};
})();
