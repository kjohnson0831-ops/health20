const foodScan = (() => {
  const endpoint = 'https://health20-scanner-kj.onrender.com/scan';
  const labels = ['Calories (kcal)','Protein (g)','Sodium (mg)','Saturated fat (g)','Fiber (g)'];
  function card() {
    return `<section><details><summary>Scan food</summary>
      <p>Take a photo or choose one from Photos. Scanning sends the selected image to OpenAI through Render.</p>
      <form id="scan-photo">
        <label>Photo type<select name="mode"><option value="plate">Plate of food</option><option value="label">Nutrition Facts label</option></select></label>
        <label>Food photo<input required type="file" accept="image/*" name="photo"></label>
        <label>Personal scanner code<input required type="password" name="code" autocomplete="off"></label>
        <button class="primary">Analyze photo</button>
      </form><p role="status" id="scan-status"></p><div id="scan-review"></div>
    </details></section>`;
  }
  async function jpeg(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, 1500 / Math.max(img.width,img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(img.width*scale));
      canvas.height = Math.max(1,Math.round(img.height*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg',0.82);
    } finally { URL.revokeObjectURL(url); }
  }
  function review(items) {
    const slots = mealNutrition.slots.map(s=>`<option value="${s.key}">${s.label}${todayView.mealEntry(todayIndex,s.key)?' (already logged)':''}</option>`);
    return `<form id="scan-log"><label>Log to<select name="slot">${slots.join('')}</select></label>
      ${items.map((item,i)=>`<fieldset><legend>Food ${i+1}</legend>
        <label>Food and portion<input required maxlength="100" name="food" value="${esc(item.name)}"></label>
        <label>Servings eaten<input required type="number" name="amount" step="any" min="0" max="100" value="1"></label>
        <details><summary>Nutrition per serving</summary>${labels.map((label,j)=>`<label>${label}<input type="number" name="nutrient" step="any" min="0" max="100000" value="${item.nutrition[j] ?? ''}"></label>`).join('')}</details>
      </fieldset>`).join('')}<button class="primary">Log meal</button></form>`;
  }
  async function analyze(form) {
    const status = document.getElementById('scan-status');
    const panel = document.getElementById('scan-review');
    panel.replaceChildren();
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Analyzing photo…';
    try {
      const image = await jpeg(form.elements.photo.files[0]);
      const response = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+form.elements.code.value},body:JSON.stringify({image,mode:form.elements.mode.value}),signal:AbortSignal.timeout(120000)});
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Scan unavailable.');
      panel.innerHTML = review(data.items);
      status.textContent = 'Review portions and nutrition before logging. Blank values mean unknown.';
    } catch(error) {status.textContent = error.message || 'Could not scan photo.';}
    finally {button.disabled = false;}
  }
  function log(form) {
    const key = form.elements.slot.value;
    const recipe = [], amounts = [];
    for (const field of form.querySelectorAll('fieldset')) {
      const amount = field.elements.amount.valueAsNumber;
      if (!amount) continue;
      amounts.push(amount);
      recipe.push({key:'custom',name:field.elements.food.value.trim(),unit:'serving',quantity:1,
        nutrition:Array.from(field.querySelectorAll('[name=nutrient]'),f=>f.value===''?null:f.valueAsNumber)});
    }
    if (!recipe.length || !mealNutrition.validRecipe(recipe)) return alert('Check the food names and enter at least one portion.');
    if (todayView.mealEntry(todayIndex,key) && !confirm('Replace the meal already logged in this slot?')) return;
    state.mealLog ??= {};
    state.mealLog[today] ??= {};
    state.mealLog[today][key] = {day:todayIndex,recipe,amounts,text:recipe.map(i=>i.name).join(', ')};
    state.checks['m'+week+todayIndex+key+'0'] = true;
    save(); render(); announce('Scanned meal logged.');
  }
  document.addEventListener('submit',event=>{
    if (event.target.id === 'scan-photo') {event.preventDefault(); analyze(event.target);}
    if (event.target.id === 'scan-log') {event.preventDefault(); log(event.target);}
  });
  return {card};
})();
