const foodScan = (() => {
  const labels = ['Calories (kcal)','Protein (g)','Sodium (mg)','Saturated fat (g)','Total fiber (g)', 'Soluble fiber (g)'];
  const nutrientKeys = ['caloriesKcal', 'proteinG', 'sodiumMg', 'saturatedFatG', 'fiberG', 'solubleFiberG'];

  function importCard() {
    return `<details name="meal-method"><summary>Import from ChatGPT</summary>
      <p>Send your photo in your Health20 chat, then paste the reply below.</p>
      <a class="import-chat-link" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a>
      <form id="import-meal"><label>ChatGPT reply<textarea name="reply" required maxlength="50000" rows="4" placeholder="Paste your ChatGPT reply here"></textarea></label>
        <button class="primary">Review meal</button></form>
      <p role="status" id="import-status"></p><div id="import-review"></div>
    </details>`;
  }

  function importReply(form) {
    const panel = document.getElementById('import-review');
    const status = document.getElementById('import-status');
    panel.replaceChildren();
    try {
      const raw = form.elements.reply.value;
      const items = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)).items;
      if (!Array.isArray(items) || !items.length || items.length > 20) throw Error();
      const foods = items.map(item => {
        const nutrition = nutrientKeys.map(key => item[key] ?? null);
        if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 100 ||
            !mealNutrition.validNutrition(nutrition)) throw Error();
        return {name:item.name.trim(), nutrition, source:item.source};
      });
      panel.innerHTML = review(foods, 'import-log');
      status.textContent = 'Check the portions, choose a meal, then tap Log meal.';
    } catch {
      status.textContent = 'Could not read a meal. Paste the full JSON reply from your Health20 chat.';
    }
  }

  function foodRow(item) {
    return `<fieldset><legend>Food</legend>
        <label>Food and portion<input required maxlength="100" name="food" value="${esc(item.name)}"></label>
        <label>Servings eaten<input required type="number" name="amount" step="any" min="0" max="100" value="${esc(item.amount ?? 1)}"></label>
        <label>Nutrition source<select name="source">${['Unspecified','Label','Estimate'].map(source => `<option${source === item.source ? ' selected' : ''}>${source}</option>`).join('')}</select></label>
        <details><summary>Nutrition per serving</summary>${labels.map((label,j)=>`<label>${label}<input type="number" name="nutrient" step="any" min="0" max="100000" value="${esc(item.nutrition?.[j] ?? '')}"></label>`).join('')}</details>
      <button type="button" data-drop-food>Remove food</button></fieldset>`;
  }

  function portions(entry) {
    return entry.recipe.map((item,i) => ({
      name:item.key === 'custom' ? item.name : item.name + ' (' + item.unit + ')',
      nutrition:mealNutrition.summarize([item],[1]).totals,
      amount:entry.amounts[i], source:item.source || (item.key === 'custom' ? 'Unspecified' : 'Estimate')
    }));
  }

  function editCard(entry,key) {
    return `<details><summary>Edit ${key.startsWith('snack-') ? 'snack' : 'meal'}</summary>${review(portions(entry),'edit-'+key,key)}</details>
      <button type="button" data-save-favorite="${key}">Save to favorites</button>`;
  }

  function saveFavorite(name,items) {
      const meals = state.favoriteMeals ??= [];
      const existing = meals.findIndex(meal => meal.name.toLowerCase() === name.slice(0,100).toLowerCase());
      const record = {name:name.slice(0,100),items};
      if (existing >= 0) {
        if (!confirm('Replace the saved meal with this name?')) return;
        meals[existing] = record;
      } else meals.push(record);
      refreshFavorites(); announce('Meal saved to favorites.');
  }

  function openFavorites() {
    const dialog = document.getElementById('saved-food-dialog');
    document.querySelector('[data-open-favorites]').focus();
    dialog.showModal();
  }

  function refreshFavorites() {
    const wasOpen = document.getElementById('saved-food-dialog')?.open;
    save();
    render();
    if (wasOpen) openFavorites();
  }

  function favoritesCard() {
    const meals = Array.isArray(state.favoriteMeals) ? state.favoriteMeals : [];
    return `<button type="button" class="saved-trigger" data-open-favorites aria-haspopup="dialog" aria-controls="saved-food-dialog">Saved foods &amp; meals</button>
      <dialog class="food-entry saved-library" id="saved-food-dialog" aria-labelledby="saved-food-title">
      <div class="saved-heading"><h2 id="saved-food-title">Saved foods &amp; meals</h2><button type="button" data-close-favorites autofocus>Close</button></div>
      <details><summary>Add a saved food or meal</summary>
      <form id="create-favorite"><label>Saved name<input required maxlength="100" name="savedName" placeholder="e.g. Blueberry oatmeal"></label>
      ${foodRow({name:'',nutrition:[]})}<button type="button" data-add-food>Add ingredient</button>
      <button class="primary">Save for later</button></form></details>
      ${meals.length ? `<label>Search saved foods and meals<input type="search" id="favorite-search" placeholder="Search meals or ingredients"></label>
      <p class="muted">Choose a favorite to adjust portions and log it.</p>
      <p id="favorite-empty" hidden>No matching meals.</p>
      ${meals.map((meal,i) => {
        const totals = nutrientKeys.map((_,j) => meal.items.every(item => Number.isFinite(item.nutrition?.[j])) ? meal.items.reduce((sum,item)=>sum+item.nutrition[j]*(item.amount ?? 1),0) : null);
        const summary = [totals[0] == null ? null : Math.round(totals[0])+' kcal',totals[1] == null ? null : Math.round(totals[1])+' g protein',totals[5] == null ? null : Math.round(totals[5]*10)/10+' g soluble fiber'].filter(Boolean).join(' · ');
        return `<article data-favorite-row data-search="${esc([meal.name,...meal.items.map(item=>item.name)].join(' ').toLowerCase())}">
          <details><summary><strong>${esc(meal.name)}</strong> · Log again</summary>
          ${review(meal.items,'favorite-'+i)}
          <button type="button" data-rename-favorite="${i}">Rename saved meal</button>
          <button type="button" data-delete-favorite="${i}">Remove saved meal</button></details>
          <p class="muted">${esc(summary || 'Nutrition not available')}</p></article>`;
      }).join('')}` : '<p class="muted">Save a food here or choose Save to favorites on a logged meal.</p>'}</dialog>`;
  }

  function loggingCard() {
    return `<section class="food-entry meal-methods"><h2>Log a meal</h2>
      ${importCard()}
      <details name="meal-method"><summary>Enter food by hand</summary>${review([{name:'',nutrition:[]}], 'manual-log')}</details>
      ${favoritesCard()}</section>`;
  }

  document.addEventListener('input', event => {
    if (event.target.id !== 'favorite-search') return;
    const query = event.target.value.trim().toLowerCase();
    let count = 0;
    document.querySelectorAll('[data-favorite-row]').forEach(row => {
      row.hidden = !row.dataset.search.includes(query);
      if (!row.hidden) count++;
    });
    document.getElementById('favorite-empty').hidden = count > 0;
  });

  function review(items, id = 'scan-log', editKey = '') {
    const nextSlot = mealNutrition.slots.find(slot => !todayView.mealEntry(day,slot.key))?.key ?? 'snack';
    const slots = mealNutrition.slots.map(s=>`<option value="${s.key}"${nextSlot === s.key ? ' selected' : ''}>${s.label}${todayView.mealEntry(day,s.key)?' (already logged)':''}</option>`);
    slots.push(`<option value="snack"${nextSlot === 'snack' ? ' selected' : ''}>Snack</option>`);
    const snack = id === 'snack-log';
    const addFood = id.startsWith('favorite-') ? '' : '<button type="button" data-add-food>Add food</button>';
    return `<form id="${id}"${editKey ? ' data-edit-snack="' + editKey + '"' : ''}>${editKey ? `<input type="hidden" name="slot" value="${editKey}">` : snack ? '<input type="hidden" name="slot" value="snack">' : `<label>Log to ${days[day]} · ${todayView.weekDate(day)}<select name="slot">${slots.join('')}</select></label>`}
      ${items.map(foodRow).join('')}${addFood}<button class="primary">${editKey ? 'Save changes' : snack ? 'Log snack' : 'Log meal'}</button></form>`;
  }
  function snacksCard(index) {
    const date = todayView.weekDate(index);
    const rows = todayView.snackKeys(date).map(key => {
      const entry = todayView.mealEntry(index, key, date);
      if (!entry) return '';
      return `<div><strong>${esc(entry.text)}</strong><p class="muted">${todayView.nutritionLine(entry.totals)}</p>
        ${editCard(entry,key)}
        <button type="button" data-remove-snack="${key}">Remove snack</button></div>`;
    }).join('');
    return `<section class="food-entry meal-snacks"><h2>Snacks</h2>${rows || '<p class="muted">No snacks logged.</p>'}
      <details><summary>Add snack</summary>${review([{name:'',nutrition:Array(labels.length).fill(null)}], 'snack-log')}</details></section>`;
  }

  document.addEventListener('click', event => {
    const action = event.target.closest('button');
    if (action?.hasAttribute('data-open-favorites')) return openFavorites();
    if (action?.hasAttribute('data-close-favorites')) return action.closest('dialog').close();
    if (event.target.id === 'saved-food-dialog') {
      const rect = event.target.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.target.close();
      return;
    }
    if (action?.hasAttribute('data-add-food')) {
      if (action.form.querySelectorAll('fieldset').length >= 20) return alert('Maximum 20 foods per meal.');
      action.insertAdjacentHTML('beforebegin',foodRow({name:'',nutrition:[]}));
      action.previousElementSibling.querySelector('input').focus();
      return;
    }
    if (action?.hasAttribute('data-drop-food')) return action.closest('fieldset').remove();
    if (action?.dataset.saveFavorite) {
      const entry = todayView.mealEntry(day,action.dataset.saveFavorite);
      const name = prompt('Name this saved meal',entry.text.slice(0,80))?.trim();
      if (!name) return;
      saveFavorite(name,portions(entry)); return;
    }
    if (action?.dataset.renameFavorite !== undefined) {
      const meal = state.favoriteMeals[Number(action.dataset.renameFavorite)];
      if (!meal) return;
      const name = prompt('Rename saved meal',meal.name)?.trim();
      if (!name) return;
      meal.name = name.slice(0,100);
      refreshFavorites(); announce('Saved meal renamed.'); return;
    }
    if (action?.dataset.deleteFavorite !== undefined && confirm('Remove this saved meal?')) {
      state.favoriteMeals.splice(Number(action.dataset.deleteFavorite),1);
      refreshFavorites(); return;
    }
    const button = event.target.closest('[data-remove-snack]');
    if (!button || !confirm('Remove this snack from the log?')) return;
    todayView.removeMeal(day, button.dataset.removeSnack);
    render();
    announce('Snack removed.');
  });

  function log(form) {
    const date = todayView.weekDate(day);
    let key = form.elements.slot?.value;
    if (key === 'snack') {
      let number = 1;
      while (state.mealLog?.[date]?.['snack-' + number]) number++;
      key = 'snack-' + number;
    }
    const recipe = [], amounts = [];
    for (const field of form.querySelectorAll('fieldset')) {
      const amount = field.elements.amount.valueAsNumber;
      if (!amount) continue;
      amounts.push(amount);
      recipe.push({key:'custom',name:field.elements.food.value.trim(),unit:'serving',quantity:1,source:field.elements.source?.value || 'Unspecified',
        nutrition:Array.from(field.querySelectorAll('[name=nutrient]'),f=>f.value===''?null:f.valueAsNumber)});
    }
    if (!recipe.length || !mealNutrition.validRecipe(recipe)) return alert('Check the food names and enter at least one portion.');
    if (form.id === 'create-favorite') {
      const name = form.elements.savedName.value.trim();
      if (!name) return alert('Enter a name for this favorite.');
      return saveFavorite(name,portions({recipe,amounts}));
    }
    if (form.dataset?.editSnack && !todayView.mealEntry(day,key)) return;
    if (!form.dataset?.editSnack && todayView.mealEntry(day,key) && !confirm('Replace the meal already logged in this slot?')) return;
    state.mealLog ??= {};
    state.mealLog[date] ??= {};
    state.mealLog[date][key] = {day,recipe,amounts,text:recipe.map(i=>i.name).join(', ')};
    state.checks['m'+week+day+key+'0'] = true;
    save(); todayView.showLoggedMeal(key);
  }
  document.addEventListener('submit',event=>{
    if (event.target.id === 'import-meal') {event.preventDefault(); importReply(event.target);}
    if (event.target.id?.startsWith('favorite-') || event.target.dataset?.editSnack || ['create-favorite','manual-log','import-log','scan-log','snack-log'].includes(event.target.id)) {event.preventDefault(); log(event.target);}
  });
  return {loggingCard, card: importCard, snacksCard, favoritesCard, editCard};
})();
