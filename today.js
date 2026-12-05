const todayView = (() => {
  const thresholds = [2200, 180, 2000, 14, 30, 10, 10000];
  const numberFormat = new Intl.NumberFormat('en-US', {maximumFractionDigits: 1});
  const wholeNumber = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});

  function weekDate(index) {
    const date = new Date(monday);
    date.setDate(date.getDate() + index);
    return dateKey(date);
  }

  function mealText(index, slot) {
    const plan = mealEditor.configured(index, slot);
    if (plan) return mealEditor.describe(plan);
    if (index === 6) return 'No meal planned.';
    if (slot === 'b') {
      return `1 whole hard-boiled egg, 5 egg whites${[1, 4].includes(index) ? ', strawberries' : ''}.`;
    }
    return meals[index][slot === 'l' ? 0 : 1];
  }

  function getAmounts(recipe, entry) {
    if (!Array.isArray(entry?.amounts) || entry.amounts.length !== recipe.length) return null;
    return entry.amounts.every(value => Number.isFinite(value) && value >= 0 && value <= 100)
      ? entry.amounts : null;
  }

  function mealEntry(index, key, date = weekDate(index)) {
    const entry = state.mealLog?.[date]?.[key];
    const recipe = mealNutrition.validRecipe(entry?.recipe) ? entry.recipe : mealNutrition.ingredients(index, key);
    const amounts = getAmounts(recipe, entry);
    return amounts?.some(value => value > 0) ? {
      recipe, amounts, text: typeof entry.text === 'string' ? entry.text : mealEditor.describe(recipe),
      ...mealNutrition.summarize(recipe, amounts),
    } : null;
  }

  function saveMeal(index, key, amounts) {
    const existing = mealEntry(index, key);
    const recipe = existing?.recipe ?? mealEditor.recipe(index, key);
    if (!recipe.length || !getAmounts(recipe, {amounts}) || !amounts.some(value => value > 0)) return false;
    const date = weekDate(index);
    state.mealLog ??= {};
    state.mealLog[date] ??= {};
    state.mealLog[date][key] = {day: index, amounts, recipe, text: existing?.text ?? mealText(index, key)};
    state.checks['m' + week + index + key + '0'] = true;
    save();
    return true;
  }

  let recentMeal = null;

  function showLoggedMeal(key) {
    recentMeal = {date:weekDate(day), key};
    render();
    document.querySelector('#meal-confirmation')?.focus?.();
    announce('Meal saved.');
  }

  function confirmation(index) {
    if (!recentMeal || recentMeal.date !== weekDate(index)) return '';
    const {date, key} = recentMeal;
    recentMeal = null;
    const entry = mealEntry(index, key);
    if (!entry) return '';
    const label = loggedSlots(date).find(slot => slot.key === key).label;
    const weekday = new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {weekday:'long',timeZone:'UTC'});
    const summary = ['kcal','g protein'].map((unit,i) => entry.totals[i] === null
      ? (i === 0 ? 'Calories unknown' : 'Protein unknown')
      : formatAmount(entry.totals[i],i) + ' ' + unit + (entry.incomplete[i] ? ' (partial)' : ''));
    return `<section tabindex="-1" id="meal-confirmation"><h2>${label} logged for ${weekday}</h2>
      <p>Meal estimate · ${summary.join(' · ')}</p>
      ${date <= today ? `<button type="button" data-view-nutrition="${date}">View daily totals</button>` : ''}</section>`;
  }

  function removeMeal(index, key) {
    if (!mealEntry(index, key)) return;
    delete state.mealLog[weekDate(index)][key];
    delete state.checks['m' + week + index + key + '0'];
    save();
  }

  function formatAmount(value, index) {
    return (index === 0 || index === 2 || index === 6 ? wholeNumber : numberFormat).format(value);
  }

  function nutritionLine(totals) {
    if (totals.every(value => value === null)) return 'Nutrition unavailable';
    return totals.flatMap((value, index) => value === null ? [] :
      [`${formatAmount(value, index)} ${['kcal', 'g protein', 'mg sodium', 'g sat. fat', 'g fiber', 'g soluble fiber'][index]}`]
    ).join(' · ');
  }

  function mealCards(index) {
    return mealNutrition.slots.map(({key, label}) => {
      const plan = mealEditor.recipe(index, key);
      const entry = mealEntry(index, key);
      const recipe = entry?.recipe ?? plan;
      const amounts = entry?.amounts ?? recipe.map(item => item.quantity);
      const {totals, incomplete} = entry ?? mealNutrition.summarize(recipe);
      const partial = incomplete.some(Boolean);
      const editor = mealEditor.renderEditor(key);
      const description = entry
        ? mealEditor.describe(recipe.map((item, i) => ({...item, quantity:amounts[i]})).filter(item => item.quantity > 0))
        : mealText(index, key);
      const fields = recipe.map((item, i) => `
        <label class="portion-field"><span>${esc(item.name)} (${esc(item.unit)})</span>
          <input name="portion${i}" type="number" required min="0" max="100"
            step="any" inputmode="decimal" value="${amounts[i]}">
        </label>`).join('');
      const headline = [totals[0] == null ? '' : formatAmount(totals[0],0)+' kcal',
        totals[1] == null ? '' : formatAmount(totals[1],1)+' g protein'].filter(Boolean).join(' · ');
      return `<section id="meal-${key}" class="diary-meal food-entry">
        <div class="meal-heading"><h2>${label}</h2><small>${entry ? 'Logged' : recipe.length ? 'Planned' : 'Unplanned'}</small></div>
        <p>${esc(description)}</p>
        ${headline ? `<p class="meal-macros">${headline}</p>` : ''}
        ${editor}
        ${entry ? foodScan.editCard(entry,key) : recipe.length ? `<button type="button" class="primary" data-add-meal="${key}">Log this meal</button>` : ''}
        ${recipe.length ? `<details class="meal-options"><summary>${entry ? 'Meal details &amp; options' : 'Portions &amp; meal plan'}</summary>
          <p class="muted">${nutritionLine(totals)}${partial ? '<br>Missing nutrition values are excluded.' : ''}</p>
          ${entry ? `<button type="button" data-remove-meal="${key}">Remove from log</button>` : `
          <form data-meal-form="${key}">${fields}
            <p class="muted">Enter 0 for ingredients you skipped.</p>
            <button class="primary">Log adjusted meal</button></form>`}
          <button type="button" data-meal-editor-open="${key}" ${editor ? 'hidden' : ''}>Edit meal plan</button>
          ${entry ? '' : check([`${label} completed`], 'm' + week + index + key)}</details>` :
          (editor ? '' : `<button type="button" data-meal-editor-open="${key}">Plan this meal</button>`)}
      </section>`;
    }).join('');
  }

  function manualNumber(value) {
    if (value === '' || value == null || !['string', 'number'].includes(typeof value)) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  let selectedDate = null;

  function selectDate(value) {
    if (value && (!Number.isFinite(progressCharts.timeOf(value)) || value > today)) return false;
    selectedDate = value && value !== today ? value : null;
    return true;
  }

  function snackKeys(date) {
    return Object.keys(state.mealLog?.[date] || {}).filter(key => /^snack-\d+$/.test(key));
  }

  function loggedSlots(date) {
    return mealNutrition.slots.concat(snackKeys(date).map(key => ({key, label:'Snack'})));
  }

  function dailyTotals(date) {
    const partial = Array(6).fill(false);
    const totals = Array(targets.length).fill(null);
    const index = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
    for (const {key} of loggedSlots(date)) {
      const entry = mealEntry(index, key, date);
      if (!entry) continue;
      entry.incomplete.forEach((missing, i) => { partial[i] ||= missing; });
      entry.totals.forEach((value, i) => { if (value !== null) totals[i] = (totals[i] ?? 0) + value; });
    }
    const values = targets.map((_, i) => manualNumber(state.nutrition[date]?.['n' + i]));
    return {totals, values, partial};
  }

  function resultText(value, index) {
    if (value === null) return 'No entry yet';
    const unit = targets[index][2];
    const remaining = formatAmount(Math.max(0, thresholds[index] - value), index);
    if (index === 2 || index === 3) {
      if (value > thresholds[index]) {
        return `${formatAmount(value - thresholds[index], index)} ${unit} above limit`;
      }
      return value === thresholds[index] ? 'At daily limit' : `${remaining} ${unit} below limit`;
    }
    return value >= thresholds[index] ? 'Daily minimum reached' : `${remaining} ${unit} to daily minimum`;
  }

  let mode = 'day';
  function setMode(value) { mode = value === 'week' ? 'week' : 'day'; }

  function sources(date, nutrient, manual) {
    const index = (new Date(date+'T00:00:00Z').getUTCDay()+6)%7;
    const rows = [];
    if (manual !== null) rows.push('Manual daily total overrides meal estimates.');
    for (const {key,label} of loggedSlots(date)) {
      const entry = mealEntry(index,key,date);
      if (!entry || nutrient === 6) continue;
      entry.recipe.forEach((item,j) => {
        if (!entry.amounts[j]) return;
        const value = mealNutrition.summarize([item],[entry.amounts[j]]).totals[nutrient];
        const source = item.key !== 'custom' ? 'Estimate' : item.source || 'Unspecified';
        const amount = value === null ? 'Unknown' : formatAmount(value,nutrient)+' '+targets[nutrient][2]+' · '+esc(source);
        rows.push(esc(label)+' · '+esc(item.name)+' · '+amount);
      });
    }
    return rows.map(row => '<p>'+row+'</p>').join('') || '<p>No entries for this date.</p>';
  }

  function weekSummary(date) {
    const cursor = new Date(date+'T00:00:00Z');
    cursor.setUTCDate(cursor.getUTCDate()-(cursor.getUTCDay()+6)%7);
    const start = cursor.toISOString().slice(0,10);
    const sums = targets.map(()=>0), counts = targets.map(()=>0), partials = targets.map(()=>false);
    let logged = 0, end;
    for (let d=0; d<7; d++,cursor.setUTCDate(cursor.getUTCDate()+1)) {
      end = cursor.toISOString().slice(0,10);
      if (end > today) continue;
      const {values,totals,partial} = dailyTotals(end);
      const numbers = values.map((v,i)=>v ?? totals[i]);
      if (numbers.some(v=>v !== null) || loggedSlots(end).some(slot=>mealEntry(d,slot.key,end))) logged++;
      numbers.forEach((v,i)=>{
        if (v === null) return;
        sums[i] += v; counts[i]++;
        if (values[i] === null && partial[i]) partials[i] = true;
      });
    }
    return `<p>${start} to ${end} · ${logged} of 7 days logged</p><h3>Daily averages</h3><div class="nutrition-grid">${targets.map(([label,,unit],i)=>
      `<div class="nutrition-item"><strong>${label}</strong><span class="nutrition-value">${counts[i] ? formatAmount(sums[i]/counts[i],i)+' '+unit : '—'}</span><small>${counts[i]} ${counts[i] === 1 ? 'day' : 'days'} with a value${partials[i] ? ' · Partial estimate' : ''}</small></div>`).join('')}</div>`;
  }

  function nutritionCard() {
    const date = selectedDate || today;
    const historical = date !== today;
    const {totals, values, partial} = dailyTotals(date);
    const dateLabel = new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
    const rows = targets.map(([label, target, unit], i) => {
      const value = values[i] ?? totals[i];
      return `<details class="nutrition-item"><summary>
        <strong>${label}</strong>
        <span class="nutrition-value">${value === null ? '—' : `${formatAmount(value, i)} ${unit}`}</span>
        <span class="nutrition-detail muted">Target ${target} ${unit} · ${partial[i] && values[i] === null ? 'Partial estimate' : resultText(value, i)}${values[i] !== null ? ' · Manual total' : ''}</span>
      </summary>${sources(date,i,values[i])}</details>`;
    }).join('');
    const fields = [6, 0, 1, 2, 3, 4, 5].map(i => `
      <label>${targets[i][0]} (${targets[i][2]})<input type="number" min="0" step="any" inputmode="decimal"
        name="n${i}" value="${values[i] ?? ''}"></label>`).join('');
    const heading = historical ? 'Nutrition for ' + dateLabel : 'Today’s nutrition';
    const card = `<section class="nutrition-summary"><h2>${mode === 'week' ? 'Weekly nutrition' : heading}</h2><div>${['day','week'].map(m=>`<button data-nutrition-mode="${m}" aria-pressed="${m===mode}">${m==='day'?'Day':'Week'}</button>`).join(' ')}</div><label class="nutrition-date-label">View nutrition by date<input id="nutrition-date" type="date" value="${date}" max="${today}"></label>
      ${historical ? '<button type="button" id="nutrition-today">Back to today</button>' : ''}
      ${mode === 'week' ? weekSummary(date) : '<div class="nutrition-grid">'+rows+'</div>'}`;
    if (historical || mode === 'week') return card + '</section>';
    return card + `
      <p class="muted">Meal estimates cover the planned ingredients you log. Include unlogged snacks, drinks, and any missing nutrition in your manual daily totals.</p>
      <details class="meal-portions">
        <summary>Log steps or daily totals</summary>
        <p>Enter your full daily total for a nutrient to use it in place of the meal estimate. Leave a field blank to use the estimate again.</p>
        <form id="nutrition">${fields}<button class="primary">Save totals</button></form>
      </details></section>`;
  }

  function notesList() {
    const selected = state.visibleHabits ?? [7, 8];
    const manual = [2, 7, 8, 9, 10].filter(id => selected.includes(id));
    const rows = manual.map(id => ({key:'h' + today + id, label:habits[id]}));
    const added = state.dailyNotes?.[today] ?? [];
    added.forEach((label, i) => rows.push({key:'note-' + today + '-' + i, label}));
    const checks = rows.map(({key, label}) => `<label class="check"><input type="checkbox" data-key="${key}" ${state.checks[key] ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('');
    return `<div id="today-notes"><h2>Notes for today</h2>${checks}<form id="add-note"><input aria-label="New note for today" name="note" placeholder="Add a note for today" required maxlength="160"><button>Add</button></form></div>`;
  }

  function nextSteps() {
    const index = todayIndex;
    const plannedMeals = mealNutrition.slots.filter(({key}) => mealEditor.recipe(index, key).length);
    const nextMeal = plannedMeals.find(({key}) => !mealEntry(index, key));
    const routine = trainingHistory.selectedRoutine();
    const plan = customize.workoutPlan(routine);
    const workoutTitle = routine === 6 && plan.title === 'Recovery' && !plan.exercises.length ? 'Rest or gentle walking' : plan.title;
    const meal = !plannedMeals.length ? '<p>No meals planned today.</p>'
      : nextMeal ? `<p><strong>${nextMeal.label}</strong><br>${esc(mealText(index, nextMeal.key))}</p>`
      : '<p>All planned meals logged.</p>';
    return `<section><h2>Up next</h2><div class="today-actions">
      <div><h3>Meals</h3>${meal}
        <button type="button" data-open-today="1"${nextMeal ? ` data-jump-meal="${nextMeal.key}"` : ''}>Open meal plan</button>
      </div>
      <div><h3>Workout</h3><p>${esc(workoutTitle)}</p>
        ${plan.goal ? `<p class="muted">${state.cardio[week + trainingHistory.logDay(routine)] || 0} / ${plan.goal} min cardio</p>` : ''}
        <button type="button" data-open-today="2">${trainingHistory.activeRoutine() === routine ? 'Resume workout' : 'Open workout'}</button>
      </div>
    </div></section>`;
  }

  return {setMode, snackKeys, loggedSlots, nutritionLine, notesList, showLoggedMeal, confirmation, selectDate, mealEntry, mealCards, nextSteps, nutritionCard, removeMeal, saveMeal, weekDate};
})();
