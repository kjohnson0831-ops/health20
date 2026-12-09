const customize = (() => {
  let shoppingEdit = false;
  let removedGrocery = null;
  let workoutDraft = null;
  const groceryGroups = () => Object.entries(groceries);
  const normalize = value => String(value ?? '').trim();
  const validId = value => typeof value === 'string' && /^(?:\d+|c[\w-]+)$/.test(value);
  let idCounter = 0;

  function newId() {
    if (globalThis.crypto?.randomUUID) return 'c' + crypto.randomUUID();
    return 'c' + Date.now().toString(36) + '-' + idCounter++;
  }

  function groceryItems(group) {
    const data = state.shoppingList;
    const hidden = Array.isArray(data?.hidden) ? data.hidden : [];
    const added = Array.isArray(data?.added) ? data.added : [];
    return [
      ...groceryGroups()[group][1].map((name, i) => ({id: String(i), name, group}))
        .filter(item => !hidden.includes(group + '-' + item.id)),
      ...added.filter(item => item && item.group === group && validId(item.id) && typeof item.name === 'string'),
    ];
  }

  function addGrocery(name, group) {
    const label = normalize(name);
    if (!label || label.length > 100 || !Number.isInteger(group) || !groceryGroups()[group]) return false;
    if (!Array.isArray(state.shoppingList?.added)) state.shoppingList = {...state.shoppingList, added: []};
    state.shoppingList.added.push({id: newId(), group, name: label});
    save();
    return true;
  }

  function removeGrocery(group, id) {
    const item = groceryGroups()[group] && groceryItems(group).find(item => item.id === id);
    if (!item) return false;
    state.shoppingList ??= {};
    if (id.startsWith('c')) {
      state.shoppingList.added = state.shoppingList.added.filter(entry => entry.id !== id);
    } else {
      if (!Array.isArray(state.shoppingList.hidden)) state.shoppingList.hidden = [];
      state.shoppingList.hidden.push(group + '-' + id);
    }
    removedGrocery = item;
    save();
    return true;
  }

  function undoGrocery() {
    if (!removedGrocery) return false;
    const {id, group} = removedGrocery;
    if (id.startsWith('c')) {
      state.shoppingList.added.push(removedGrocery);
    } else {
      state.shoppingList.hidden = state.shoppingList.hidden.filter(key => key !== group + '-' + id);
    }
    removedGrocery = null;
    save();
    return true;
  }

  function shoppingPage() {
    const groups = groceryGroups();
    return `<h1>Shopping</h1>
      <section>${actionPopup('new-grocery','Add a grocery item', `
        <form id="grocery-add" class="edit-form">
          <label>Item name<input type="text" name="item" maxlength="100" required placeholder="e.g., Almond milk"></label>
          <label>Category<select name="group">${groups.map(([name], i) => `<option value="${i}">${esc(name)}</option>`).join('')}</select></label>
          <button class="primary">Add item</button>
        </form>`, 'food-entry')}
      </section>
      <div class="row list-actions">
        <button type="button" data-grocery-edit>${shoppingEdit ? 'Done editing list' : 'Edit grocery list'}</button>
        ${removedGrocery ? '<button type="button" data-grocery-undo>Undo last removal</button>' : ''}
      </div>
      ${groups.map(([name], group) => `<section><h2>${esc(name)}</h2>
        ${groceryItems(group).map(item => {
          const key = 'g' + week + group + '-' + item.id;
          return `<div class="editable-item">
            <label class="check"><input type="checkbox" data-key="${key}" ${state.checks[key] ? 'checked' : ''}>${esc(item.name)}</label>
            ${shoppingEdit ? `<button type="button" data-grocery-remove="${item.id}" data-group="${group}" aria-label="Remove ${esc(item.name)}">Remove</button>` : ''}
          </div>`;
        }).join('') || '<p class="muted">No items in this category.</p>'}</section>`).join('')}
      <button type="button" data-reset="g">Reset this week’s shopping checkmarks</button>`;
  }

  function workoutPlan(index) {
    const stored = state.workoutPlans?.[index];
    if (stored && typeof stored.title === 'string' && Number.isInteger(stored.goal) &&
        stored.goal >= 0 && stored.goal <= 300 && Array.isArray(stored.exercises) &&
        stored.exercises.every(item => item && validId(item.id) && typeof item.text === 'string')) return stored;
    if (index === 6) return {title: 'Recovery', goal: 0, exercises: []};
    return {
      title: workouts[index][0],
      goal: goals[index],
      exercises: workouts[index].slice(1).map((text, id) => ({id: String(id), text})),
    };
  }

  function workoutTotals() {
    return days.reduce((totals, _, index) => ({
      minutes: totals.minutes + (state.cardio[week + index] || 0),
      goal: totals.goal + workoutPlan(index).goal,
    }), {minutes: 0, goal: 0});
  }

  function cardioSummary() {
    const {minutes, goal} = workoutTotals();
    if (!goal) return `<p>${minutes} min logged this week</p>`;
    return `<p>${minutes} / ${goal} min</p><progress aria-label="Weekly cardio" max="${goal}" value="${minutes}"></progress>`;
  }

  function workoutEditor() {
    return `<section><h2>Edit ${esc(workoutPlan(day).title)}</h2>
      <form id="workout-editor" class="edit-form">
        <label>Workout name<input type="text" name="title" required maxlength="80" value="${esc(workoutDraft.title)}"></label>
        <label>Cardio goal (minutes)<input type="number" name="goal" min="0" max="300" step="1" inputmode="numeric" required value="${esc(workoutDraft.goal)}"></label>
        <h3>Exercises</h3>
        <p class="muted">Include sets, reps, or duration, for example Bench press · 3 × 10.</p>
        ${workoutDraft.exercises.map((item, i) => `<div class="editable-item">
          <label>Exercise ${i + 1}<input type="text" name="exercise-${item.id}" required maxlength="140" value="${esc(item.text)}"></label>
          <button type="button" data-workout-remove="${item.id}" aria-label="Remove exercise ${i + 1}">Remove</button>
        </div>`).join('')}
        <button type="button" data-workout-add>Add exercise</button>
        <div class="row">
          <button class="primary">Save workout</button>
          <button type="button" data-workout-cancel>Cancel</button>
        </div>
      </form>
    </section>`;
  }

  function workoutPage() {
    const plan = workoutPlan(day);
    const rest = day === 6 && !plan.exercises.length && !plan.goal;
    const showWorkout = `<section>
      <h2>${esc(plan.title)}</h2>
      ${rest ? '' : trainingHistory.sessionControls(day)}
      ${restTimer.card()}
      ${plan.exercises.map(item => trainingHistory.workoutCard(item, day)).join('')}
      ${rest ? '<p>Rest or gentle walking.</p>' : `
        <h3 class="cardio-title">Cardio${plan.goal ? ` · ${plan.goal} min goal` : ''}</h3>
        <p class="big">${state.cardio[week + trainingHistory.logDay(day)] || 0} min</p>
        <div class="row"><button data-min="-5">−5</button><button data-min="5">+5</button><button data-min="10">+10</button></div>`}
      <button type="button" class="workout-edit" data-workout-edit>Edit workout</button>
    </section>`;
    const routines = days.map((_, index) => {
      const selected = index === day;
      return `<button type="button" data-day="${index}" aria-pressed="${selected}" class="${selected ? 'active' : ''}">${esc(workoutPlan(index).title)}</button>`;
    }).join('');
    return `<h1>Workout</h1>${actionPopup('change-routine',`Change routine · ${esc(plan.title)}`, `<div class="routine-picker" role="group" aria-label="Choose a routine">${routines}</div>`, 'food-entry')}${workoutDraft ? workoutEditor() : showWorkout}
      <section><h2>Weekly cardio</h2>${cardioSummary()}
        ${days.map((label, i) => {
          const {goal} = workoutPlan(i);
          const minutes = state.cardio[week + i] || 0;
          return goal || minutes ? `<p>${label}: ${minutes}${goal ? ' / ' + goal : ''} min</p>` : '';
        }).join('')}
      </section>
      <section><details><summary>Training guidance</summary><p>Warm up 5 minutes. Rest 60–90 seconds between sets. Use moderate weights, breathe continuously, and avoid maximum-effort lifts. Moderate cardio should allow conversation. Follow clinician guidance on intensity.</p></details></section>`;
  }

  function focus(selector) {
    document.querySelector(selector)?.focus({preventScroll: true});
  }

  function captureWorkout(values) {
    return {
      title: values.get('title') ?? '',
      goal: values.get('goal') ?? '',
      exercises: workoutDraft.exercises.map(({id}) => ({id, text: values.get('exercise-' + id) ?? ''})),
    };
  }

  function saveWorkout(index, values) {
    const title = normalize(values.title);
    const goal = Number(values.goal);
    const exercises = values.exercises.map(item => ({id: item.id, text: normalize(item.text)}));
    if (!title || values.goal === '' || !Number.isInteger(goal) || goal < 0 || goal > 300 ||
        exercises.some(item => !item.text)) return false;
    state.workoutPlans ??= {};
    state.workoutPlans[index] = {title, goal, exercises};
    save();
    return true;
  }

  function handleClick(button) {
    if (button.hasAttribute('data-grocery-edit')) {
      shoppingEdit = !shoppingEdit;
      render();
      focus('[data-grocery-edit]');
    } else if (button.dataset.groceryRemove) {
      if (!removeGrocery(Number(button.dataset.group), button.dataset.groceryRemove)) return;
      render();
      focus('[data-grocery-undo]');
      announce('Item removed.');
    } else if (button.hasAttribute('data-grocery-undo')) {
      if (!undoGrocery()) return;
      render();
      focus('[data-grocery-edit]');
      announce('Item restored.');
    } else if (button.hasAttribute('data-workout-edit')) {
      workoutDraft = workoutPlan(day);
      render();
      focus('#workout-editor [name=title]');
    } else if (button.hasAttribute('data-workout-cancel')) {
      cancelEdit();
      render();
      focus('[data-workout-edit]');
    } else if (button.hasAttribute('data-workout-add') || button.dataset.workoutRemove) {
      workoutDraft = captureWorkout(new FormData(button.form));
      if (button.dataset.workoutRemove) {
        workoutDraft.exercises = workoutDraft.exercises.filter(item => item.id !== button.dataset.workoutRemove);
        render();
        focus('[data-workout-add]');
      } else {
        const id = newId();
        workoutDraft.exercises.push({id, text: ''});
        render();
        document.querySelector(`[name="exercise-${id}"]`).focus();
      }
    }
  }

  function handleSubmit(form) {
    const values = new FormData(form);
    if (form.id === 'grocery-add') {
      const group = Number(values.get('group'));
      if (!addGrocery(values.get('item'), group)) {
        alert('Enter an item name.');
        return;
      }
      render();
      document.querySelector('[data-popup="new-grocery"]').focus({preventScroll:true});
      document.getElementById('new-grocery').showModal();
      document.querySelector('#grocery-add select').value = String(group);
      focus('#grocery-add [name=item]');
      announce('Item added to shopping.');
    } else if (form.id === 'workout-editor') {
      if (!saveWorkout(day, captureWorkout(values))) {
        alert('Enter a workout name, cardio goal, and a name for each exercise.');
        return;
      }
      cancelEdit();
      render();
      focus('[data-workout-edit]');
      announce('Workout saved.');
    }
  }

  function cancelEdit() { workoutDraft = null; }

  return {shoppingPage, workoutPage, workoutPlan, cardioSummary, handleClick, handleSubmit, cancelEdit};
})();
