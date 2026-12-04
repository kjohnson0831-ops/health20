// Rounded reference values per 100 g of the specified cooked or ready-to-eat food.
// Columns: kcal, protein (g), sodium (mg), saturated fat (g), dietary fiber (g).
const mealNutrition = (() => {
  const foods = {
    egg: ['Whole egg', 155, 12.6, 124, 3.27, 0],
    eggWhite: ['Egg whites', 52, 10.9, 166, 0, 0],
    strawberry: ['Strawberries', 32, 0.7, 1, 0.02, 2],
    chicken: ['Chicken breast', 165, 31, 74, 1.01, 0],
    turkey: ['Lean ground turkey', 203, 27, 79, 2.7, 0],
    beef: ['Extra-lean ground beef', 174, 26, 67, 2.9, 0],
    salmon: ['Salmon', 206, 22.1, 61, 2.4, 0],
    cod: ['Cod', 89, 19.9, 66, 0.13, 0],
    shrimp: ['Shrimp', 99, 24, 111, 0.06, 0],
    rice: ['White rice', 130, 2.7, 1, 0.08, 0.4],
    blackBeans: ['Black beans', 132, 8.9, 1, 0.14, 8.7],
    redBeans: ['Red kidney beans', 127, 8.7, 2, 0.07, 6.4],
    avocado: ['Avocado', 160, 2, 7, 2.13, 6.7],
    yuca: ['Boiled yuca', 112, 1.2, 14, 0.06, 1.8],
    broccoli: ['Broccoli', 35, 2.4, 41, 0.08, 3.3],
    sweetPotato: ['Sweet potato', 90, 2, 36, 0.05, 3.3],
    greenBeans: ['Green beans', 35, 1.9, 1, 0.06, 3.2],
    salad: ['Salad greens', 17, 1.4, 8, 0.04, 2.1],
    asparagus: ['Asparagus', 22, 2.4, 14, 0.05, 2],
    pasta: ['Chickpea pasta', 165, 9.5, 15, 0.42, 5.5],
    spinach: ['Spinach', 23, 2.9, 79, 0.06, 2.2],
    tomatoes: ['Tomatoes', 18, 0.9, 5, 0.03, 1.2],
    plantain: ['Boiled green plantain', 116, 0.8, 5, 0.14, 2.3],
    cabbage: ['Cabbage', 23, 1.3, 8, 0.03, 1.9],
    mixedVeg: ['Mixed vegetables', 60, 2.9, 22, 0.09, 4.4],
  };

  function ingredient(key, quantity, unit, gramsPerUnit, step = 0.25) {
    return {key, quantity, unit, gramsPerUnit, step, name: foods[key][0]};
  }

  const ounce = (key, quantity) => ingredient(key, quantity, 'oz', 28.35);
  const cup = (key, quantity, grams) => ingredient(key, quantity, 'cup', grams);
  const rice = cup('rice', 0.5, 158);
  const beans = cup('blackBeans', 0.5, 172);
  const redBeans = cup('redBeans', 0.5, 177);
  const yuca = cup('yuca', 0.75, 206);
  const broccoli = cup('broccoli', 1, 156);
  const avocado = ingredient('avocado', 0.25, 'fruit', 150);
  const chicken = ounce('chicken', 7);
  const turkey = ounce('turkey', 7);
  const salmon = ounce('salmon', 7);
  const egg = ingredient('egg', 1, 'egg', 50, 1);
  const eggWhite = ingredient('eggWhite', 5, 'whites', 33, 1);
  const lunches = [
    [chicken, rice, beans, avocado],
    [turkey, ingredient('sweetPotato', 1, 'medium', 114), cup('greenBeans', 1, 125)],
    [ounce('beef', 6), rice, beans],
    [chicken, cup('pasta', 1, 140), cup('spinach', 0.5, 30), cup('tomatoes', 0.5, 180)],
    [chicken, ingredient('plantain', 1, 'medium', 179), beans],
    [ounce('shrimp', 8), rice, beans, cup('cabbage', 1, 150)],
  ];
  const dinners = [
    [salmon, yuca, broccoli],
    [chicken, rice, redBeans, cup('salad', 1, 47)],
    [ounce('cod', 8), yuca, cup('asparagus', 1, 180), avocado],
    [turkey, rice, beans, broccoli],
    [salmon, rice, broccoli, avocado],
    [chicken, yuca, cup('mixedVeg', 1, 160)],
  ];

  const slots = [
    {key: 'b', label: 'Breakfast'},
    {key: 'l', label: 'Lunch'},
    {key: 'd', label: 'Dinner'},
  ];

  function ingredients(day, slot) {
    if (day < 0 || day > 5) return [];
    if (slot === 'l') return lunches[day];
    if (slot === 'd') return dinners[day];
    if (slot === 'b') {
      return [egg, eggWhite, ...([1, 4].includes(day) ? [cup('strawberry', 0.5, 152)] : [])];
    }
    return [];
  }

  const available = [...new Map(
    [egg, eggWhite, cup('strawberry', 1, 152), ...lunches.flat(), ...dinners.flat()]
      .map(item => [item.key, {...item, quantity: 1}])
  ).values()].sort((a, b) => a.name.localeCompare(b.name));

  function validNutrition(values) {
    return Array.isArray(values) && [5, 6].includes(values.length) && values.every(value =>
      value === null || (Number.isFinite(value) && value >= 0 && value <= 100000));
  }

  function validRecipe(recipe) {
    return Array.isArray(recipe) && recipe.length <= 20 && recipe.every(item =>
      item && typeof item.name === 'string' && item.name.length > 0 && item.name.length <= 100 &&
      typeof item.unit === 'string' && item.unit.length > 0 && item.unit.length <= 20 &&
      Number.isFinite(item.quantity) && item.quantity >= 0.01 && item.quantity <= 100 &&
      ((item.key === 'custom' && (item.nutrition === undefined || validNutrition(item.nutrition))) || (Object.hasOwn(foods, item.key) && Number.isFinite(item.gramsPerUnit)
        && item.gramsPerUnit > 0 && item.gramsPerUnit <= 1000))
    );
  }

  function valuesPerUnit(item) {
    if (item.key === 'custom') return item.nutrition?.slice() ?? Array(6).fill(null);
    return foods[item.key].slice(1).map(value => value * item.gramsPerUnit / 100);
  }

  function summarize(recipe, amounts = recipe.map(item => item.quantity)) {
    const totals = Array(6).fill(null);
    const incomplete = Array(6).fill(false);
    recipe.forEach((item, index) => {
      const amount = amounts[index];
      if (amount === 0) return;
      const values = valuesPerUnit(item);
      if (values.length === 5) values.push(values[4] === 0 ? 0 : null);
      values.forEach((value, i) => {
        if (value === null) incomplete[i] = true;
        else totals[i] = (totals[i] ?? 0) + value * amount;
      });
    });
    return {totals, incomplete};
  }

  return {slots, ingredients, summarize, available, validRecipe, validNutrition};
})();
