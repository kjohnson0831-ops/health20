const mealEditor = (() => {
  let active = null;
  const maxIngredients = 20;
  const nutrientLabels = ['Calories (kcal)', 'Protein (g)', 'Sodium (mg)', 'Saturated fat (g)', 'Total fiber (g)', 'Soluble fiber (g)'];

  function savedFoods() {
    return Array.isArray(state.savedFoods)
      ? state.savedFoods.filter(item => item?.key === 'custom' && mealNutrition.validRecipe([item]))
      : [];
  }

  function customNutritionFields(item, index) {
    if (item.key !== 'custom') return '';
    return `<details class="meal-portions food-nutrition"${active.openNutrition === index ? ' open' : ''}>
      <summary>Nutrition per serving for ${esc(item.name)}</summary>
      <p class="muted">Use one serving from the label or recipe. Leave unknown values blank.</p>
      <div class="food-nutrition-fields">${nutrientLabels.map((label, i) => `
        <label>${label}<input type="number" inputmode="decimal" name="nutrient-${index}-${i}"
          min="0" max="100000" step="any" value="${esc(item.nutrition?.[i] ?? '')}"></label>`).join('')}</div>
    </details>`;
  }


  function configured(index, key) {
    const plan = state.mealPlans?.[index]?.[key];
    return mealNutrition.validRecipe(plan) ? plan : null;
  }

  function recipe(index, key) {
    return configured(index, key) ?? mealNutrition.ingredients(index, key);
  }

  function describe(items) {
    if (!items.length) return 'No meal planned.';
    return items.map(item => `${item.name} · ${item.quantity} ${item.unit}`).join('; ');
  }

  function renderEditor(key) {
    if (active?.key !== key) return '';
    const rows = active.items.map((item, i) => `
      <div class="editable-item">
        <label>${esc(item.name)} (${esc(item.unit)})
          <input type="number" inputmode="decimal" name="amount-${i}" min="0.01"
            max="100" step="any" required value="${esc(item.quantity)}">
        </label>
        <button type="button" data-meal-ingredient-remove="${i}" aria-label="Remove ${esc(item.name)}">Remove</button>
      </div>${customNutritionFields(item, i)}`).join('');
    const options = mealNutrition.available.map(item => `<option value="${item.key}">${esc(item.name)}</option>`).join('');
    const saved = savedFoods().map((item, i) => `<option value="saved-${i}">${esc(item.name)}</option>`).join('');
    return `<form id="meal-editor" class="edit-form">
      ${rows || '<p class="muted">Add an ingredient or a dish below.</p>'}
      <div class="editable-item">
        <label>Ingredient<select name="ingredient"><option value="">Select an ingredient</option>${saved ? `<optgroup label="Your saved foods">${saved}</optgroup>` : ''}<optgroup label="Built-in ingredients">${options}</optgroup></select></label>
        <button type="button" data-meal-ingredient-add>Add ingredient</button>
      </div>
      <div class="editable-item">
        <label>Custom food or dish<input type="text" name="custom" maxlength="100" placeholder="e.g., Homemade tomato sauce"></label>
        <button type="button" data-meal-custom-add>Add custom</button>
      </div>
      <p class="muted">Saved custom foods can be reused. Any nutrition you enter counts when the meal is logged.</p>
      <div class="row">
        <button class="primary">Save meal plan</button>
        <button type="button" data-meal-editor-cancel>Cancel</button>
      </div>
      ${configured(day, key) ? '<button type="button" data-meal-plan-reset>Restore original meal</button>' : ''}
    </form>`;
  }

  function capture() {
    const form = document.getElementById('meal-editor');
    const data = new FormData(form);
    active.items = active.items.map((item, index) => {
      const quantity = String(data.get('amount-' + index) ?? '');
      if (item.key !== 'custom') return {...item, quantity};
      const nutrition = nutrientLabels.map((_, i) => data.get(`nutrient-${index}-${i}`) ?? '');
      return {...item, quantity, nutrition};
    });
    return {form, data};
  }

  function focus(selector) {
    document.querySelector(selector)?.focus({preventScroll: true});
  }

  function cancel() { active = null; }

  function close(message) {
    const {key} = active;
    cancel();
    render();
    focus(`[data-meal-editor-open="${key}"]`);
    if (message) announce(message);
  }

  function handleClick(button) {
    if (button.dataset.mealEditorOpen) {
      const key = button.dataset.mealEditorOpen;
      active = {key, items: recipe(day, key)};
      render();
      focus('#meal-editor input, #meal-editor select');
      return;
    }
    if (!active) return;
    if (button.hasAttribute('data-meal-editor-cancel')) {
      close();
      return;
    }
    if (button.hasAttribute('data-meal-plan-reset')) {
      delete state.mealPlans[day][active.key];
      save();
      close('Original meal restored.');
      return;
    }
    const {form, data} = capture();
    if (button.dataset.mealIngredientRemove !== undefined) {
      active.items.splice(Number(button.dataset.mealIngredientRemove), 1);
      delete active.openNutrition;
      render();
      focus('#meal-editor select');
      return;
    }
    if (active.items.length >= maxIngredients) {
      alert('This meal can have up to 20 ingredients.');
      return;
    }
    const custom = button.hasAttribute('data-meal-custom-add');
    const field = form.elements[custom ? 'custom' : 'ingredient'];
    const value = String(data.get(custom ? 'custom' : 'ingredient') ?? '').trim();
    if (!value) {
      field.focus();
      return;
    }
    const item = custom
      ? {key: 'custom', name: value, unit: 'serving', quantity: 1}
      : value.startsWith('saved-') ? savedFoods()[Number(value.slice(6))]
        : mealNutrition.available.find(item => item.key === value);
    if (!item) return;
    active.items.push(item);
    active.openNutrition = custom ? active.items.length - 1 : undefined;
    render();
    if (custom) document.querySelector(`#meal-editor [name="nutrient-${active.items.length - 1}-0"]`)?.focus();
    else focus(`#meal-editor [name="amount-${active.items.length - 1}"]`);
  }

  function handleSubmit() {
    if (!active) return;
    capture();
    const items = active.items.map(item => {
      const quantity = Number(item.quantity);
      if (item.key !== 'custom') return {...item, quantity};
      const nutrition = item.nutrition.map(value => value === '' ? null : Number(value));
      return {...item, quantity, nutrition};
    });
    if (!mealNutrition.validRecipe(items)) {
      alert('Enter a valid amount for each ingredient.');
      return;
    }
    state.mealPlans ??= {};
    state.mealPlans[day] ??= {};
    state.mealPlans[day][active.key] = items;
    const foods = new Map(savedFoods().map(item => [item.name.toLowerCase(), item]));
    for (const item of items.filter(item => item.key === 'custom')) {
      const key = item.name.toLowerCase();
      if (item.nutrition.some(value => value !== null) || !foods.has(key)) {
        foods.set(key, {...item, quantity: 1});
      }
    }
    state.savedFoods = [...foods.values()];
    save();
    close('Meal plan saved.');
  }

  return {configured, recipe, describe, renderEditor, handleClick, handleSubmit, cancel};
})();
