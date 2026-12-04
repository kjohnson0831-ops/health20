const trainingHistory = (() => {
  let weeksBack = 0;
  const dayMs = 86400000;
  const dateFormat = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
  const numberFormat = new Intl.NumberFormat('en-US', {maximumFractionDigits:2});
  const formatDate = key => dateFormat.format(new Date(key + 'T00:00:00Z'));
  const amount = value => numberFormat.format(value);

  function offsetDate(key, offset) {
    return new Date(Date.parse(key + 'T00:00:00Z') + offset * dayMs).toISOString().slice(0, 10);
  }

  function workoutKey(index, id, mondayKey = week) {
    return 'w' + mondayKey + index + '-' + id;
  }

  function activeRoutine() {
    const session = state.activeWorkout;
    return session?.date === today && Number.isInteger(session.index) && session.index >= 0 && session.index < 7
      ? session.index : null;
  }

  function selectedRoutine() {
    const choice = state.workoutSelection;
    if (choice?.date === today && Number.isInteger(choice.index) && choice.index >= 0 && choice.index < 7) return choice.index;
    return activeRoutine() ?? todayIndex;
  }

  function logDay(index) {
    return activeRoutine() === index ? todayIndex : index;
  }

  function exerciseId(index, id) {
    return logDay(index) === index ? id : 'routine:' + index + ':' + id;
  }

  function activity(index) {
    const exercises = customize.workoutPlan(index).exercises;
    const counts = exercises.map(item => {
      const id = index === todayIndex ? item.id : 'routine:' + index + ':' + item.id;
      return [id, setRows(buckets(today)[id]).length, Boolean(state.checks[workoutKey(todayIndex, id)])];
    });
    return {counts, cardio:state.cardio[week + todayIndex] || 0};
  }

  function hasActivity(index) {
    const current = activity(index);
    const before = state.activeWorkout?.baseline;
    const initial = new Map((before?.counts || []).map(([id, sets, checked]) => [id, {sets, checked}]));
    return current.cardio > (before?.cardio || 0) || current.counts.some(([id, sets, checked]) =>
      sets > (initial.get(id)?.sets || 0) || (checked && !initial.get(id)?.checked));
  }

  function start(index) {
    state.activeWorkout = {date:today, index, baseline:activity(index)};
    save();
  }

  function sessionControls(index) {
    const weekday = new Intl.DateTimeFormat('en-US', {weekday:'long', timeZone:'UTC'}).format(new Date(today + 'T00:00:00Z'));
    const dateLabel = weekday + ', ' + formatDate(today);
    if (activeRoutine() === index) return `<p>Logging this workout for <strong>${dateLabel}</strong>.</p>
      <button type="button" data-end-session>${hasActivity(index) ? 'Finish workout' : 'Cancel workout'}</button>`;
    return `<button class="primary" type="button" data-start-session>Start this workout</button>
      <p class="muted">Start to log this routine for today, ${dateLabel}.</p>`;
  }

  function exerciseName(text) {
    return text.split(/\s[·|–—]\s/)[0].trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function validSet(entry) {
    return entry && Number.isInteger(entry.reps) && entry.reps > 0 && entry.reps <= 999 &&
      (entry.weight === null || (Number.isFinite(entry.weight) && entry.weight >= 0 && entry.weight <= 2000));
  }

  function buckets(date) {
    const data = state.workoutSets?.[date];
    return data && typeof data === 'object' ? data : {};
  }

  function setRows(entry) {
    return Array.isArray(entry?.sets) ? entry.sets.filter(validSet) : [];
  }

  function previousSets(date, label) {
    const target = exerciseName(label);
    const earlier = Object.keys(state.workoutSets ?? {}).filter(key => key < date && /^\d{4}-\d{2}-\d{2}$/.test(key)).sort().reverse();
    for (const key of earlier) {
      const sets = Object.values(buckets(key)).filter(entry => typeof entry?.label === 'string' && exerciseName(entry.label) === target).flatMap(setRows);
      if (sets.length) return {date:key, sets};
    }
    return null;
  }

  function setText(entry) {
    return entry.weight === null ? `${entry.reps} reps` : `${amount(entry.weight)} lb × ${entry.reps} reps`;
  }

  function recordSet(index, item, repsValue, weightValue) {
    const date = todayView.weekDate(logDay(index));
    if (date > today) return false;
    const reps = Number(repsValue);
    const weight = String(weightValue ?? '').trim() === '' ? null : Number(weightValue);
    const next = {reps, weight};
    if (!validSet(next)) return false;
    const current = buckets(date)[exerciseId(index, item.id)];
    const sets = setRows(current);
    if (sets.length >= 100) return false;
    state.workoutSets ??= {};
    state.workoutSets[date] = {...buckets(date), [exerciseId(index, item.id)]:{routine:index, routineTitle:customize.workoutPlan(index).title, label:item.text, sets:[...sets,next]}};
    save();
    return true;
  }

  function removeSet(index, id, position) {
    const date = todayView.weekDate(logDay(index));
    id = exerciseId(index, id);
    const entry = buckets(date)[id];
    const sets = setRows(entry);
    if (!Number.isInteger(position) || !sets[position]) return false;
    sets.splice(position, 1);
    if (sets.length) state.workoutSets[date][id] = {...entry, sets};
    else delete state.workoutSets[date][id];
    save();
    return true;
  }

  function rememberCheck(input) {
    const id = input.dataset.exerciseCheck;
    const key = input.dataset.key;
    if (!id || !input.checked || state.exerciseNames?.[key]) return;
    const exercise = customize.workoutPlan(day).exercises.find(item => item.id === id);
    if (!exercise) return;
    state.exerciseNames ??= {};
    state.exerciseNames[key] = exercise.text;
  }

  function workoutCard(item, index) {
    const key = workoutKey(logDay(index), exerciseId(index, item.id));
    const date = todayView.weekDate(logDay(index));
    const sets = setRows(buckets(date)[exerciseId(index, item.id)]);
    const previous = previousSets(date, item.text);
    return `<div class="exercise-card">
      <label class="check"><input type="checkbox" data-key="${key}" data-exercise-check="${item.id}" ${state.checks[key] ? 'checked' : ''}>${esc(item.text)}</label>
      ${date > today ? '' : `<details id="sets-${item.id}" class="meal-portions set-panel">
        <summary>Log sets${sets.length ? ` (${sets.length})` : ''}</summary>
        ${previous ? `<p class="muted">Last time · ${formatDate(previous.date)}<br>${previous.sets.map(setText).join(' · ')}</p>` : ''}
        ${sets.length ? `<ol class="logged-sets">${sets.map((entry,i) => `<li>
          <span>${setText(entry)}</span>
          <button type="button" data-remove-workout-set="${item.id}" data-position="${i}" aria-label="Remove set ${i+1} for ${esc(item.text)}">Remove</button></li>`).join('')}</ol>` : ''}
        <form data-workout-set="${item.id}" class="set-form">
          <label>Weight (lb)<input type="number" name="weight" min="0" max="2000" step="any" inputmode="decimal" placeholder="Optional"></label>
          <label>Reps<input type="number" name="reps" min="1" max="999" step="1" inputmode="numeric" required></label>
          <button class="primary">Add set</button>
        </form>
      </details>`}
    </div>`;
  }

  function showSetPanel(id, message) {
    render();
    const panel = document.getElementById('sets-' + id);
    if (panel) {
      panel.open = true;
      panel.querySelector('input[name=weight]')?.focus({preventScroll:true});
    }
    announce(message);
  }

  function submitSet(form) {
    const id = form.dataset.workoutSet;
    const item = customize.workoutPlan(day).exercises.find(exercise => exercise.id === id);
    if (!item) return;
    const values = new FormData(form);
    if (recordSet(day, item, values.get('reps'), values.get('weight'))) showSetPanel(id, 'Set saved.');
    else alert('Enter a valid number of reps and weight. Each exercise can have up to 100 sets per day.');
  }

  function clickRemove(button) {
    const id = button.dataset.removeWorkoutSet;
    if (removeSet(day, id, Number(button.dataset.position))) showSetPanel(id, 'Set removed.');
  }

  function dayHistory(mondayKey, index) {
    const date = offsetDate(mondayKey, index);
    const meals = todayView.loggedSlots(date).flatMap(({key,label}) => {
      const entry = todayView.mealEntry(index, key, date);
      if (entry) return [{label, text:entry.text}];
      return state.checks['m' + mondayKey + index + key + '0'] ? [{label, text:'Marked complete'}] : [];
    });
    const prefix = workoutKey(index, '', mondayKey);
    const checks = Object.keys(state.checks).filter(key => key.startsWith(prefix) && state.checks[key]);
    const names = checks.map(key => state.exerciseNames?.[key]).filter(name => typeof name === 'string');
    const sets = Object.values(buckets(date)).filter(entry => typeof entry?.label === 'string' && setRows(entry).length);
    const cardio = Number(state.cardio[mondayKey + index]) || 0;
    return {date, meals, completed:checks.length, names, sets, cardio};
  }

  function weeklyHistory() {
    const first = offsetDate(week, -7 * weeksBack);
    const last = offsetDate(first, 6);
    const records = days.map((_, index) => dayHistory(first, index));
    const cardio = records.reduce((sum, record) => sum + record.cardio, 0);
    return `<section id="weekly-history">
      <h2>Weekly history</h2>
      <p>${weeksBack === 0 ? '<strong>This week</strong><br>' : ''}${formatDate(first)} – ${formatDate(last)}</p>
      <div class="row">
        <button type="button" data-week-history="older">Previous week</button>
        <button type="button" data-week-history="newer" ${weeksBack === 0 ? 'disabled' : ''}>Next week</button>
        ${weeksBack ? '<button type="button" data-week-history="current">This week</button>' : ''}
      </div>
      <p><strong>${cardio} min</strong> cardio logged</p>
      ${records.map((record, i) => {
        const {date, meals, completed, names, sets, cardio} = record;
        const hasData = meals.length || completed || sets.length || cardio;
        return `<details class="meal-portions history-day"><summary>${days[i]} · ${formatDate(date)}${hasData ? '' : ' · No activity'}</summary>
          ${hasData ? `<ul>
            ${meals.map(({label,text}) => `<li><strong>${label}:</strong> ${esc(text)}</li>`).join('')}
            ${completed ? `<li>${completed} exercise${completed === 1 ? '' : 's'} checked off${names.length ? `: ${names.map(esc).join('; ')}` : ''}</li>` : ''}
            ${sets.map(entry => `<li><strong>${Number.isInteger(entry.routine) && days[entry.routine] ? esc(entry.routineTitle || customize.workoutPlan(entry.routine).title) + " · " : ""}${esc(entry.label)}:</strong> ${setRows(entry).map(setText).join(' · ')}</li>`).join('')}
            ${cardio ? `<li>${cardio} min cardio</li>` : ''}</ul>` : '<p>No meals, workouts, or cardio logged.</p>'}</details>`;
      }).join('')}
    </section>`;
  }

  function selectWeek(button) {
    const direction = button.dataset.weekHistory;
    if (direction === 'older') weeksBack++;
    if (direction === 'newer') weeksBack = Math.max(0, weeksBack - 1);
    if (direction === 'current') weeksBack = 0;
    render();
    document.querySelector(`[data-week-history="${weeksBack ? direction : 'older'}"]`)?.focus({preventScroll:true});
  }

  return {hasActivity, activeRoutine, selectedRoutine, logDay, start, sessionControls, workoutCard, rememberCheck, submitSet, clickRemove, weeklyHistory, selectWeek,
    recordSet, removeSet, dayHistory, previousSets};
})();
