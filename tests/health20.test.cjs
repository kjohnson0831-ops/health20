const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('index.html');

function app(backup = {}) {
  const elements = {};
  const storage = {output: null};
  const context = vm.createContext({
    assert,
    document: {
      getElementById(id) {
        return elements[id] ??= {addEventListener() {}, querySelector() { return {}; }};
      },
      addEventListener() {},
    },
    window: {addEventListener() {}, matchMedia() { return {matches: false}; }},
    navigator: {},
    localStorage: {
      getItem() { return JSON.stringify(backup); },
      setItem(key, value) { assert.equal(key, 'health20-v1'); storage.output = JSON.parse(value); },
    },
  });
  for (const match of html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)) {
    vm.runInContext(read(match[1]), context, {filename: match[1]});
  }
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], context, {filename:'index.html'});
  return {run: code => vm.runInContext(code, context), storage};
}

test('weekly history reads older meals, checks and cardio after the Monday rollover', () => {
  const {run} = app({
    checks: {'w2026-11-300-0': true, 'm2026-11-300l0': true},
    cardio: {'2026-11-300': 20},
    mealLog: {'2026-11-30': {b:{day:0, amounts:[1,5]}}},
  });
  run(`
    updateDate(new Date(2026, 11, 7, 12));
    const prior = trainingHistory.dayHistory('2026-11-30', 0);
    assert.equal(prior.meals.length, 2);
    assert.equal(prior.meals[0].label, 'Breakfast');
    assert.equal(prior.meals[1].text, 'Marked complete');
    assert.equal(prior.completed, 1);
    assert.equal(prior.cardio, 20);
    const current = trainingHistory.dayHistory(week, 0);
    assert.equal(current.completed, 0);
    assert.equal(current.cardio, 0);
    assert.equal(current.meals.length, 0);
  `);
});

test('set logging saves optional weights, persists through reopening and finds the previous session', () => {
  const {run,storage} = app();
  run(`
    updateDate(new Date(2026, 10, 30, 12));
    const exercise = customize.workoutPlan(0).exercises[0];
    assert.equal(trainingHistory.recordSet(0, exercise, '8', '95.5'), true);
    assert.equal(trainingHistory.recordSet(0, exercise, '10', ''), true);
    assert.equal(trainingHistory.recordSet(0, exercise, '0', '80'), false);
    assert.equal(trainingHistory.recordSet(1, exercise, '10', '80'), false);
  `);
  const reopened = app(storage.output);
  reopened.run(`
    updateDate(new Date(2026, 11, 7, 12));
    const previous = trainingHistory.previousSets(today, 'Bench press · 4 × 8');
    assert.equal(previous.date, '2026-11-30');
    assert.equal(previous.sets[0].weight, 95.5);
    assert.equal(previous.sets[0].reps, 8);
    assert.equal(previous.sets[1].weight, null);
    assert.equal(trainingHistory.dayHistory('2026-11-30',0).sets.length, 1);
    assert.equal(trainingHistory.removeSet(0, '0', 0), false);
  `);
});

test('meal estimates and offline asset versions still work', () => {
  app().run(`
    updateDate(new Date(2026, 11, 7, 12));
    assert.equal(todayView.saveMeal(0, 'b', [1,5]), true);
    assert.equal(Math.round(todayView.mealEntry(0, 'b').totals[0]), 163);
    assert.equal(todayView.saveMeal(0, 'b', [0,0]), false);
  `);
  for (const match of html.matchAll(/<script src="([^"]+)"><\/script>/g)) {
    assert.ok(read('sw.js').includes(`'./${match[1]}'`), `Offline bundle should include ${match[1]}`);
  }
});

test('reviewed photo portions update meal history and daily nutrition', () => {
  const {run} = app();
  run(`
    updateDate(new Date(2026,11,7,12));
    document.querySelector = () => ({});
    announce = () => {};
    const field = {elements:{food:{value:'Greek yogurt'},amount:{valueAsNumber:1.5}},
      querySelectorAll:()=>[100,16,50,0,null].map(n=>({value:n===null?'':String(n),valueAsNumber:n}))};
    let submit;
    document.addEventListener = (name,listener)=>{ if(name==='submit')submit=listener; };
  `);
  run(read('food-scan.js').replace('const foodScan =','const testedScan ='));
  run(`
    submit({target:{id:'scan-log',elements:{slot:{value:'b'}},querySelectorAll:()=>[field]},preventDefault(){}});
    assert.deepEqual(Array.from(todayView.mealEntry(todayIndex,'b').totals),[150,24,75,0,null,null]);
    assert.ok(todayView.nutritionCard().includes('Partial estimate'));
    assert.ok(trainingHistory.dayHistory(today,todayIndex).meals.length);
    tab = 1; day = 1; render();
    assert.ok(app.innerHTML.includes('Import from ChatGPT'));
    submit({target:{id:'import-log',elements:{slot:{value:'l'}},querySelectorAll:()=>[field]},preventDefault(){}});
    assert.equal(todayView.mealEntry(1,'l').totals[0],150);
    assert.equal(todayView.mealEntry(todayIndex,'l'),null);
    tab = 0; render();
    assert.ok(!app.innerHTML.includes('Import from ChatGPT'));
  `);
});

test('ChatGPT import validates nutrient units and preserves unknown values before logging', () => {
  const {run} = app();
  run(`
    let importSubmit;
    document.addEventListener = (name, listener) => { if (name === 'submit') importSubmit = listener; };
    const panel = document.getElementById('import-review');
    panel.replaceChildren = () => { panel.innerHTML = ''; };
  `);
  run(read('food-scan.js').replace('const foodScan =','const testedImport ='));
  run(`
    const food = {name:'Egg & toast', caloriesKcal:250, proteinG:14, sodiumMg:155, saturatedFatG:2, fiberG:null};
    const reply = {value:'Meal estimate: ' + JSON.stringify({items:[food]})};
    const submitImport = () => importSubmit({target:{id:'import-meal',elements:{reply}},preventDefault(){}});
    submitImport();
    assert.ok(panel.innerHTML.includes('id="import-log"'));
    assert.ok(panel.innerHTML.includes('Egg &amp; toast'));
    assert.ok(panel.innerHTML.includes('value="155"'));
    assert.equal(mealNutrition.slots.some(s => todayView.mealEntry(todayIndex,s.key)),false);
    food.solubleFiberG = 2;
    reply.value = JSON.stringify({items:[food]});
    submitImport();
    assert.ok(panel.innerHTML.includes('Soluble fiber (g)'));
    assert.equal(mealNutrition.summarize([{key:'custom',quantity:1.5,nutrition:[150,5,0,0,4,2]}]).totals[5],3);
    food.sodiumMg = '155 mg';
    reply.value = JSON.stringify({items:[food]});
    submitImport();
    assert.equal(panel.innerHTML,'');
    assert.ok(document.getElementById('import-status').textContent.includes('Could not read'));
  `);
});

test('Tuesday routine performed Wednesday keeps separate exercises and date after reload', () => {
  const {run,storage} = app();
  run(`
    updateDate(new Date(2026,11,9,12));
    const wed = customize.workoutPlan(2).exercises[0];
    const tue = customize.workoutPlan(1).exercises[0];
    trainingHistory.recordSet(2,wed,'6','');
    trainingHistory.start(1);
    assert.equal(trainingHistory.logDay(1),2);
    trainingHistory.recordSet(1,tue,'8','95');
    assert.equal(trainingHistory.dayHistory(week,1).sets.length,0);
    assert.equal(trainingHistory.dayHistory(week,2).sets.length,2);
    assert.ok(trainingHistory.weeklyHistory().includes('Back &amp; biceps · Lat pulldown'));
  `);
  app(storage.output).run(`
    updateDate(new Date(2026,11,9,12));
    assert.equal(trainingHistory.activeRoutine(),1);
    assert.equal(trainingHistory.removeSet(1,'0',0),true);
    assert.equal(trainingHistory.dayHistory(week,2).sets[0].routine,2);
    updateDate(new Date(2026,11,10,12));
    assert.equal(trainingHistory.activeRoutine(),null);
  `);
});

test('Progress import reviews a batch, rejects invalid dates and skips repeats', () => {
  const {run} = app();
  run(`
    let submitProgress;
    document.addEventListener = (name,fn) => { if(name === 'submit') submitProgress=fn; };
    const preview=document.getElementById('progress-preview'), button={};
    preview.replaceChildren=()=>{preview.innerHTML='';};
    preview.querySelector=()=>button;
    announce=()=>{};
  `);
  run(read('progress-import.js').replace('const progressImport =','const testImport ='));
  run(`
    updateDate(new Date(2026,11,3,12));
    const rows=[{date:'2026-12-01',weightLb:217.5},{date:'2026-12-02',ldlMgDl:102,hdlMgDl:56}];
    const paste=(readings)=>submitProgress({preventDefault(){},target:{id:'progress-paste',elements:{reply:{value:JSON.stringify({readings})}}}});
    paste([...rows,{date:'2026-02-30',weightLb:220}]);
    assert.equal(preview.innerHTML,'');
    paste(rows);
    assert.equal(state.logs.length,0);
    assert.ok(preview.innerHTML.includes('LDL 102 mg/dL'));
    button.onclick();
    assert.equal(state.logs.length,2);
    assert.equal(progressCharts.seriesData(state.logs).lipids[0].hdl,56);
    paste(rows);
    assert.equal(preview.innerHTML,'');
    assert.ok(document.getElementById('progress-message').textContent.includes('2 duplicates'));
  `);
});

test('an accidental start can be canceled even with earlier activity that day', () => {
  app().run(`
    updateDate(new Date(2026,11,9,12));
    const index = todayIndex;
    const item = customize.workoutPlan(index).exercises[0];
    trainingHistory.recordSet(index,item,'8','');
    state.cardio[week+index] = 10;
    trainingHistory.start(index);
    assert.ok(trainingHistory.sessionControls(index).includes('Cancel workout'));
    trainingHistory.recordSet(index,item,'10','');
    assert.ok(trainingHistory.sessionControls(index).includes('Finish workout'));
    trainingHistory.removeSet(index,item.id,1);
    assert.ok(trainingHistory.sessionControls(index).includes('Cancel workout'));
    state.cardio[week+index] += 5;
    assert.ok(trainingHistory.hasActivity(index));
  `);
});

test('Home nutrition calendar reads an earlier week and returns to today', () => {
  app({mealLog:{'2026-11-30':{b:{amounts:[1,5]}}},nutrition:{'2026-11-30':{n1:'21'}}}).run(`
    updateDate(new Date(2026,11,9,12));
    assert.ok(todayView.selectDate('2026-11-30'));
    const card = todayView.nutritionCard();
    assert.ok(card.includes('163 kcal') && card.includes('21 g') && card.includes('Manual total'));
    assert.ok(!card.includes('id="nutrition"'));
    assert.equal(todayView.selectDate('2026-12-11'),false);
    todayView.selectDate('2026-11-29');
    assert.ok(todayView.nutritionCard().includes('No entry yet'));
    todayView.selectDate(today);
    assert.ok(todayView.nutritionCard().includes('Today’s nutrition'));
  `);
});

test('meal confirmation links to totals for the logged day', () => {
  app().run(`
    updateDate(new Date(2026,11,9,12));
    tab=1; day=0;
    announce=()=>{};
    document.querySelector=()=>null;
    todayView.saveMeal(day,'b',[1,5]);
    todayView.showLoggedMeal('b');
    assert.ok(app.innerHTML.includes('Breakfast logged for Monday'));
    assert.ok(app.innerHTML.includes('data-view-nutrition="2026-12-07"'));
    todayView.selectDate('2026-12-07');
    assert.ok(todayView.nutritionCard().includes('163 kcal'));
    day=todayIndex;
    todayView.saveMeal(day,'b',[1,5,0].slice(0,mealEditor.recipe(day,'b').length));
    todayView.showLoggedMeal('b');
    assert.ok(app.innerHTML.includes('data-view-nutrition="2026-12-09"'));
  `);
});

test('notes honor manual choices and isolate checkmarks and added text by date', () => {
  const {run} = app({visibleHabits:[0, 3, 7], checks:{'h2026-12-037':true}, dailyNotes:{'2026-12-03':['Pack <lunch>']}});
  run(`
    updateDate(new Date(2026, 11, 3, 12));
    assert.match(todayView.notesList(), /Walk after meals/);
    assert.match(todayView.notesList(), /data-key="h2026-12-037" checked/);
    assert.match(todayView.notesList(), /Pack &lt;lunch&gt;/);
    assert.doesNotMatch(todayView.notesList(), /protein|sodium|workout/i);
    updateDate(new Date(2026, 11, 4, 12));
    assert.doesNotMatch(todayView.notesList(), /checked|Pack/);
  `);
});

test('manual and imported snacks accumulate on the selected date and can be removed independently', () => {
  const {run} = app();
  run(`
    updateDate(new Date(2026,11,9,12));
    day = 1;
    let submitSnack;
    document.addEventListener = (name, fn) => { if (name === 'submit') submitSnack = fn; };
    document.querySelector = () => null;
    const field = {elements:{food:{value:'Yogurt'},amount:{valueAsNumber:2}},
      querySelectorAll:()=>[80,6,null,0,0].map(n=>({value:n===null?'':String(n),valueAsNumber:n}))};
    const logSnack = id => submitSnack({preventDefault(){},target:{id,elements:{slot:{value:'snack'}},querySelectorAll:()=>[field]}});
  `);
  run(read('food-scan.js').replace('const foodScan =','const testSnacks ='));
  run(`
    logSnack('snack-log');
    field.elements.food.value='Crackers';
    logSnack('import-log');
    const date=todayView.weekDate(day);
    assert.equal(todayView.snackKeys(date).length,2);
    assert.equal(todayView.snackKeys(today).length,0);
    assert.equal(trainingHistory.dayHistory(week,day).meals.length,2);
    todayView.selectDate(date);
    assert.match(todayView.nutritionCard(),/320 kcal/);
    assert.match(foodScan.snacksCard(day), /Edit snack/);
    assert.match(foodScan.snacksCard(day), /max="100" value="2"/);
    const first = todayView.snackKeys(date)[0];
    field.elements.amount.valueAsNumber=1;
    field.elements.food.value='Edited yogurt';
    submitSnack({preventDefault(){},target:{dataset:{editSnack:first},elements:{slot:{value:first}},querySelectorAll:()=>[field]}});
    assert.equal(todayView.snackKeys(date).length,2);
    assert.match(todayView.nutritionCard(),/240 kcal/);
    assert.match(foodScan.snacksCard(day),/Edited yogurt/);
    todayView.removeMeal(day,first);
    assert.match(todayView.nutritionCard(),/160 kcal/);
    assert.match(foodScan.snacksCard(day),/Crackers/);
  `);
});

test('dinner card shows the logged food until it is removed', () => {
  app().run(`
    updateDate(new Date(2026,11,3,12));
    const planned = meals[3][1];
    const cards = () => todayView.mealCards(3);
    assert.ok(cards().includes(planned));
    state.mealLog[today] = {d:{amounts:[0.5],recipe:[{key:'custom',name:'Tuna',unit:'serving',quantity:1}]}};
    assert.ok(cards().includes('Tuna · 0.5 serving'));
    assert.ok(!cards().includes(planned));
    todayView.removeMeal(3,'d');
    assert.ok(cards().includes(planned));
  `);
});

test('weekly averages use known days per nutrient, with overrides and ingredient sources', () => {
  app().run(`
    updateDate(new Date(2026,11,9,12));
    const oats = {name:'Oats',key:'custom',quantity:1,unit:'serving',source:'Label',nutrition:[150,5,0,0,4,2]};
    state.mealLog['2026-12-07'] = {b:{amounts:[1],recipe:[oats]}};
    state.nutrition['2026-12-08'] = {n0:'250',n1:'0'};
    todayView.selectDate('2026-12-07');
    assert.ok(todayView.nutritionCard().includes('Breakfast · Oats · 2 g · Label'));
    todayView.setMode('week');
    const weekCard = todayView.nutritionCard();
    for (const match of ['2 of 7 days logged','200 kcal','2.5 g','1 day with a value']) assert.ok(weekCard.includes(match));
  `);
});

test('saving a food directly keeps its portions and leaves the diary untouched', () => {
  const {run} = app();
  run(`let submitFavorite;
    document.addEventListener = (type,fn) => {if(type==='submit') submitFavorite=fn};
    announce = () => {};
  `);
  run(read('food-scan.js').replace('const foodScan =','const savedFoodTest ='));
  run(`
    const field = {elements:{food:{value:'Oats'},amount:{valueAsNumber:0.5}},
      querySelectorAll:()=>[150,5,0,0,4,2].map(n=>({value:String(n),valueAsNumber:n}))};
    submitFavorite({preventDefault(){},target:{id:'create-favorite',elements:{savedName:{value:'Morning oats'}},querySelectorAll:()=>[field]}});
    assert.equal(state.favoriteMeals[0].items[0].amount,0.5);
    assert.equal(state.favoriteMeals[0].items[0].nutrition[5],2);
    assert.equal(Object.keys(state.mealLog).length,0);
    const markup = savedFoodTest.loggingCard();
    const savedForm = markup.split('<form id="favorite-0"')[1].split('</form>')[0];
    assert.ok(savedForm.includes('Log meal') && !savedForm.includes('data-add-food'));
    assert.ok(markup.split('<form id="manual-log"')[1].split('</form>')[0].includes('data-add-food'));
    assert.ok(markup.indexOf('Log a meal') < markup.indexOf('data-open-favorites'));
    assert.ok(markup.split('id="saved-food-dialog"')[1].split('</dialog>')[0].includes('Morning oats'));
  `);
});
