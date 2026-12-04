const foodScan = (() => {
  const labels = ['Calories (kcal)','Protein (g)','Sodium (mg)','Saturated fat (g)','Total fiber (g)', 'Soluble fiber (g)'];
  const nutrientKeys = ['caloriesKcal', 'proteinG', 'sodiumMg', 'saturatedFatG', 'fiberG', 'solubleFiberG'];

  function importCard() {
    return `<section class="food-entry"><details><summary>Import from ChatGPT</summary>
      <p>Send your photo in your Health20 chat, then paste the reply below.</p>
      <a class="import-chat-link" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a>
      <form id="import-meal"><label>ChatGPT reply<textarea name="reply" required maxlength="50000" rows="4" placeholder="Paste your ChatGPT reply here"></textarea></label>
        <button class="primary">Review meal</button></form>
      <p role="status" id="import-status"></p><div id="import-review"></div>
    </details></section>`;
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
        return {name:item.name.trim(), nutrition};
      });
      panel.innerHTML = review(foods, 'import-log');
      status.textContent = 'Check the portions, choose a meal, then tap Log meal.';
    } catch {
      status.textContent = 'Could not read a meal. Paste the full JSON reply from your Health20 chat.';
    }
  }

  function review(items, id = 'scan-log', editKey = '') {
    const slots = mealNutrition.slots.map(s=>`<option value="${s.key}">${s.label}${todayView.mealEntry(day,s.key)?' (already logged)':''}</option>`);
    slots.push('<option value="snack">Snack</option>');
    const snack = id === 'snack-log';
    return `<form id="${id}"${editKey ? ' data-edit-snack="' + editKey + '"' : ''}>${editKey ? `<input type="hidden" name="slot" value="${editKey}">` : snack ? '<input type="hidden" name="slot" value="snack">' : `<label>Log to ${days[day]} · ${todayView.weekDate(day)}<select name="slot">${slots.join('')}</select></label>`}
      ${items.map((item,i)=>`<fieldset><legend>Food ${i+1}</legend>
        <label>Food and portion<input required maxlength="100" name="food" value="${esc(item.name)}"></label>
        <label>Servings eaten<input required type="number" name="amount" step="any" min="0" max="100" value="${item.amount ?? 1}"></label>
        <details><summary>Nutrition per serving</summary>${labels.map((label,j)=>`<label>${label}<input type="number" name="nutrient" step="any" min="0" max="100000" value="${item.nutrition[j] ?? ''}"></label>`).join('')}</details>
      </fieldset>`).join('')}<button class="primary">${editKey ? 'Save changes' : snack ? 'Log snack' : 'Log meal'}</button></form>`;
  }
  function snacksCard(index) {
    const date = todayView.weekDate(index);
    const rows = todayView.snackKeys(date).map(key => {
      const entry = todayView.mealEntry(index, key, date);
      if (!entry) return '';
      return `<div><strong>${esc(entry.text)}</strong><p class="muted">${todayView.nutritionLine(entry.totals)}</p>
        <details><summary>Edit snack</summary>${review(entry.recipe.map((item,i) => ({...item,amount:entry.amounts[i]})), 'edit-' + key, key)}</details>
        <button type="button" data-remove-snack="${key}">Remove snack</button></div>`;
    }).join('');
    return `<section class="food-entry"><h2>Snacks</h2>${rows}
      <details><summary>Add snack</summary>${review([{name:'',nutrition:Array(labels.length).fill(null)}], 'snack-log')}</details></section>`;
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-remove-snack]');
    if (!button || !confirm('Remove this snack from the log?')) return;
    todayView.removeMeal(day, button.dataset.removeSnack);
    render();
    announce('Snack removed.');
  });

  function log(form) {
    const date = todayView.weekDate(day);
    let key = form.elements.slot.value;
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
      recipe.push({key:'custom',name:field.elements.food.value.trim(),unit:'serving',quantity:1,
        nutrition:Array.from(field.querySelectorAll('[name=nutrient]'),f=>f.value===''?null:f.valueAsNumber)});
    }
    if (!recipe.length || !mealNutrition.validRecipe(recipe)) return alert('Check the food names and enter at least one portion.');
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
    if (event.target.dataset?.editSnack || ['import-log','scan-log','snack-log'].includes(event.target.id)) {event.preventDefault(); log(event.target);}
  });
  return {card: importCard, snacksCard};
})();
