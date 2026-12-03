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
    const label = mealNutrition.slots.find(slot => slot.key === key).label;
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
      [`${formatAmount(value, index)} ${['kcal', 'g protein', 'mg sodium', 'g sat. fat', 'g fiber'][index]}`]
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
      const fields = recipe.map((item, i) => `
        <label class="portion-field"><span>${esc(item.name)} (${esc(item.unit)})</span>
          <input name="portion${i}" type="number" required min="0" max="100"
            step="any" inputmode="decimal" value="${amounts[i]}">
        </label>`).join('');
      return `<section id="meal-${key}">
        <h2>${label}</h2>
        <p>${esc(mealText(index, key))}</p>
        ${editor || `<button type="button" data-meal-editor-open="${key}">Edit meal</button>`}
        ${entry && entry.text !== mealText(index, key) ? `<p class="muted">Logged meal: ${esc(entry.text)}</p>` : ''}
        ${recipe.length ? `<p class="muted"><strong>${entry ? 'Logged estimate' : 'Planned estimate'}</strong><br>
          ${nutritionLine(totals)}${partial ? '<br>Missing nutrition values are excluded.' : ''}</p>
          ${entry
            ? `<button type="button" data-remove-meal="${key}">Remove from log</button>`
            : `<button type="button" class="primary" data-add-meal="${key}">Log this meal</button>`}
          <details class="meal-portions">
            <summary>${entry ? 'Edit logged portions' : 'Adjust portions for this log'}</summary>
            <form data-meal-form="${key}">
              ${fields}
              <p class="muted">Enter 0 for ingredients you skipped.</p>
              <button class="primary">${entry ? 'Update logged meal' : 'Log adjusted meal'}</button>
            </form>
          </details>
          ${entry ? '' : check([`${label} completed`], 'm' + week + index + key)}` : ''}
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

  function dailyTotals(date) {
    const partial = Array(5).fill(false);
    const totals = Array(targets.length).fill(null);
    const index = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
    for (const {key} of mealNutrition.slots) {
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

  function nutritionCard() {
    const date = selectedDate || today;
    const historical = date !== today;
    const {totals, values, partial} = dailyTotals(date);
    const dateLabel = new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
    const rows = targets.map(([label, target, unit], i) => {
      const value = values[i] ?? totals[i];
      return `<div class="nutrition-item">
        <strong>${label}</strong>
        <span class="nutrition-value">${value === null ? '—' : `${formatAmount(value, i)} ${unit}`}</span>
        <span class="nutrition-detail muted">Target ${target} ${unit} · ${partial[i] && values[i] === null ? 'Partial estimate' : resultText(value, i)}${values[i] !== null ? ' · Manual total' : ''}</span>
      </div>`;
    }).join('');
    const fields = targets.map(([label, , unit], i) => `
      <label>${label} (${unit})<input type="number" min="0" step="any" inputmode="decimal"
        name="n${i}" value="${values[i] ?? ''}"></label>`).join('');
    const heading = historical ? 'Nutrition for ' + dateLabel : 'Today’s nutrition';
    const card = `<section class="nutrition-summary"><h2>${heading}</h2><label class="nutrition-date-label">View nutrition by date<input id="nutrition-date" type="date" value="${date}" max="${today}"></label>
      ${historical ? '<button type="button" id="nutrition-today">Back to today</button>' : ''}
      <div class="nutrition-grid">${rows}</div>`;
    if (historical) return card + '</section>';
    return card + `
      <p class="muted">Meal estimates cover the planned ingredients you log. Include unlogged snacks, drinks, and any missing nutrition in your manual daily totals.</p>
      <details class="meal-portions">
        <summary>Enter daily totals manually</summary>
        <p>Enter your full daily total for a nutrient to use it in place of the meal estimate. Leave a field blank to use the estimate again.</p>
        <form id="nutrition">${fields}<button class="primary">Save totals</button></form>
      </details></section>`;
  }

  function habitsCard() {
    const {totals, values, partial} = dailyTotals(today);
    const defaultIds = [0, 3, 5, 6, 7, 8];
    const selected = Array.isArray(state.visibleHabits) ? state.visibleHabits :
      habits.map((_, id) => id).filter(id => defaultIds.includes(id) || state.checks['h' + today + id]);
    const pending = [];
    const complete = [];
    const tracking = [];
    const nutrientByHabit = {0:1, 1:0, 3:2, 4:3, 5:6};
    habits.forEach((label, id) => {
      if (!selected.includes(id)) return;
      const key = 'h' + today + id;
      const nutrient = nutrientByHabit[id];
      if (nutrient === undefined) {
        const checked = Boolean(state.checks[key]);
        (checked ? complete : pending).push(`<label class="check"><input type="checkbox" data-habit-check="${id}" ${checked ? 'checked' : ''}>${label}</label>`);
        return;
      }
      const value = values[nutrient] ?? totals[nutrient];
      const done = value !== null && value >= thresholds[nutrient];
      const amount = value === null ? 'No entry yet' : formatAmount(value, nutrient) + ' ' + targets[nutrient][2] + ' logged';
      const estimate = partial[nutrient] && values[nutrient] === null ? ' · Partial estimate' : '';
      if ([0, 2, 3].includes(nutrient)) {
        const limit = nutrient === 0 ? '2,200–2,400 kcal' : label;
        tracking.push(`<div class="habit-reading"><strong>${nutrient === 0 ? 'Calorie target · ' + limit : limit}</strong><small>${amount}${estimate}</small></div>`);
      } else {
        (done ? complete : pending).push(`<div class="habit-reading"><strong>${done ? '✓ ' : ''}${label}</strong><small>${amount} · Goal ${formatAmount(thresholds[nutrient], nutrient)} ${targets[nutrient][2]}${estimate}</small></div>`);
      }
    });
    const choices = habits.map((label, id) => `<label class="check"><input type="checkbox" name="habit" value="${id}" ${selected.includes(id) ? 'checked' : ''}>${label}</label>`).join('');
    return `<section id="daily-habits"><h2 tabindex="-1">Daily habits</h2>
      ${complete.length + pending.length ? `<p class="habit-count">${complete.length} of ${complete.length + pending.length} complete</p>` : ''}
      ${pending.join('')}
      ${complete.length ? `<details class="habit-completed"><summary>Completed (${complete.length})</summary>${complete.join('')}</details>` : ''}
      ${tracking.length ? `<h3>Daily intake</h3>${tracking.join('')}` : ''}
      ${selected.length ? '' : '<p>Choose the habits you want to see here.</p>'}
      <details class="habit-editor"><summary>Edit habits</summary><form id="habit-settings">${choices}<button class="primary">Save habits</button></form></details></section>`;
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

  return {habitsCard, showLoggedMeal, confirmation, selectDate, mealEntry, mealCards, nextSteps, nutritionCard, removeMeal, saveMeal, weekDate};
})();
