const {readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');

require('./usda-catalog.js');
const path = join(__dirname, 'usda-ru.js');
const names = [...new Set(globalThis.usdaFoods.map(food => food.name))];
const translated = new Map();
try {
  const existing = readFileSync(path, 'utf8');
  for (const entry of JSON.parse(existing.slice(existing.indexOf('['), existing.lastIndexOf(']') + 1))) {
    translated.set(...entry);
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
for (const [original, russian] of [
  ['Potato, boiled, from fresh, peel not eaten, made with oil', 'Картофель варёный с маслом, без кожуры'],
  ['Potato, boiled, from fresh, peel eaten, made with oil', 'Картофель варёный с маслом, с кожурой'],
  ['Mushrooms, white, raw', 'Шампиньоны белые, сырые'],
  ['Mushrooms, white, cooked, boiled, drained, with salt', 'Шампиньоны белые, варёные с солью, без отвара'],
  ['Mushrooms, white, cooked, boiled, drained, without salt', 'Шампиньоны белые, варёные без соли, без отвара'],
  ['Mushrooms, white, stir-fried', 'Шампиньоны белые, быстро обжаренные'],
  ['Mushrooms, white, microwaved', 'Шампиньоны белые, приготовленные в микроволновке'],
  ['Mushrooms, brown, italian, or crimini, raw', 'Шампиньоны коричневые (кримини), сырые'],
  ['Mushrooms, brown, italian, or crimini, exposed to ultraviolet light, raw', 'Шампиньоны коричневые (кримини), сырые, с УФ-обработкой'],
  ['HORMEL, Cure 81 Ham', 'Ветчина HORMEL Cure 81'],
  ['Interstate Brands Corp, Wonder Hamburger Rolls', 'Булочки для бургеров Wonder, Interstate Brands Corp'],
  ['Vitasoy USA Nasoya, Lite Silken Tofu', 'Шёлковый тофу Nasoya Lite, Vitasoy USA'],
  ['Vitasoy USA Organic Nasoya, Tofu Plus Extra Firm', 'Органический особо плотный тофу Nasoya Tofu Plus, Vitasoy USA'],
  ['Vitasoy USA, Vitasoy Organic Classic Original Soymilk', 'Органический соевый напиток Vitasoy Classic Original']
]) translated.set(original, russian);

const batches = [];
let batch = [];
let size = 0;
for (const name of names.filter(name => !translated.has(name))) {
  if (size + name.length > 3000 || batch.length === 45) {
    batches.push(batch);
    batch = [];
    size = 0;
  }
  batch.push(name);
  size += name.length + 10;
}
if (batch.length) batches.push(batch);

function save() {
  writeFileSync(path, 'globalThis.usdaRussianNames = new Map(' + JSON.stringify([...translated]) + ');\n');
}

async function translate(group) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const q = group.map((name, i) => `[${i + 1}] ${name}`).join('\n');
      const params = new URLSearchParams({client: 'gtx', sl: 'en', tl: 'ru', dt: 't', q});
      const response = await fetch('https://translate.googleapis.com/translate_a/single?' + params, {
        signal: AbortSignal.timeout(18000)
      });
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      const [segments] = await response.json();
      const output = segments.map(segment => segment[0] || '').join('');
      const rows = [...output.matchAll(/\[(\d+)\]\s*([^]*?)(?=\[\d+\]|$)/g)];
      if (rows.length !== group.length || rows.some((row, i) => Number(row[1]) !== i + 1 || !row[2].trim())) {
        if (group.length === 1) throw Error('Translation alignment failed');
        const midpoint = Math.ceil(group.length / 2);
        await translate(group.slice(0, midpoint));
        await translate(group.slice(midpoint));
        return;
      }
      rows.forEach((row, index) => translated.set(group[index], row[2].trim().replace(/\s+/g, ' ')));
      return;
    } catch (error) {
      if (attempt === 2) throw error;
      await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 1200));
    }
  }
}

async function main() {
  let next = 0;
  let done = 0;
  const failures = [];
  await Promise.all(Array.from({length: 8}, async () => {
    while (next < batches.length) {
      const index = next++;
      try { await translate(batches[index]); }
      catch (error) { failures.push(`${index}: ${error.message}`); }
      if (++done % 25 === 0) {
        save();
        console.log(`${translated.size}/${names.length}`);
      }
    }
  }));
  save();
  console.log(`${translated.size}/${names.length} unique names translated. ${failures.length} failed batches.`);
  if (failures.length) {
    console.error(failures.slice(0, 10).join('\n'));
    process.exitCode = 1;
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
