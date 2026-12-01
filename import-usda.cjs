const {execFileSync} = require('node:child_process');
const {writeFileSync} = require('node:fs');
const {join} = require('node:path');

function extract(archive, entry) {
  return execFileSync('tar', ['-xOf', join(__dirname, archive), entry], {
    encoding: 'utf8', maxBuffer: 128 * 1024 * 1024
  });
}

function* csvRows(text) {
  // These USDA tables quote every field. Embedded quotes are doubled.
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    yield Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), match => match[1].replaceAll('""', '"'));
  }
}

const folder = 'FoodData_Central_sr_legacy_food_csv_2018-04';
const legacy = new Map();
for (const [id, , name] of csvRows(extract(folder + '.zip', folder + '/food.csv'))) {
  legacy.set(id, {id: Number(id), name, source: 'USDA SR Legacy', kcal: null, p: null, f: null, c: null});
}
const fields = {1008: 'kcal', 1003: 'p', 1004: 'f', 1005: 'c'};
for (const [, id, nutrientId, amount] of csvRows(extract(folder + '.zip', folder + '/food_nutrient.csv'))) {
  const field = fields[nutrientId];
  const food = legacy.get(id);
  if (food && field && amount !== '' && Number(amount) >= 0) food[field] = Number(amount);
}
const {SurveyFoods} = JSON.parse(extract('FoodData_Central_survey_food_json_2024-10-31.zip', 'surveyDownload.json'));
const survey = SurveyFoods.map(({fdcId, description, foodNutrients}) => {
  const food = {id: fdcId, name: description, source: 'USDA FNDDS', kcal: null, p: null, f: null, c: null};
  for (const {nutrient, amount} of foodNutrients) {
    const field = fields[nutrient.id];
    if (field && Number.isFinite(amount) && amount >= 0) food[field] = amount;
  }
  return food;
});
const foods = [...legacy.values(), ...survey].filter(food => food.name && Number.isFinite(food.kcal));
writeFileSync(join(__dirname, 'usda-catalog.js'), 'globalThis.usdaFoods = ' + JSON.stringify(foods) + ';\n');
console.log(foods.reduce((counts, food) => ({...counts, [food.source]: (counts[food.source] || 0) + 1}), {}));
