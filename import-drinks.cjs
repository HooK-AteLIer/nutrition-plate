const {writeFileSync} = require('node:fs');
const {join} = require('node:path');

const text = html => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const volumes = value => [...value.matchAll(/(?:^|[^\d.,])(\d+(?:[.,]\d+)?)\s*(мл|л)(?![\p{L}])/giu)]
  .map(([, quantity, unit]) => Number(quantity.replace(',', '.')) * (unit.toLowerCase() === 'л' ? 1000 : 1))
  .filter(quantity => quantity >= 10 && quantity <= 10000);
async function read(url) {
  const response = await fetch(url, {signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

function drinks(venue, url, records) {
  return records.flatMap(({name, detail, type}) => {
    if (!name) return [];
    const sizes = [...new Set(volumes(detail || ''))];
    return (sizes.length ? sizes : [null]).map(ml => ({
      name, venue, url, ml, grams:null, drink:type || 'glass'
    }));
  });
}

async function main() {
  const maxUrl = 'https://samara.maximilians.ru/menu/bar/';
  const parkUrl = 'https://park-samara.ru/';
  const paradiseUrl = 'https://paradiz-samara.ru/menu_bar';
  const sections = ['cocktails', 'aperitifs', 'wines', 'cognac', 'whisky', 'vodka',
    'beer', 'tea-coffee', 'branded', 'lemonades'];
  const groups = await Promise.all([
    Promise.all(sections.map(async section => {
      const url = maxUrl + section + '/';
      const html = await read(url);
      return drinks('Максимилианс · барная карта Самары', url, html.split(/class="cuisine-dish"/).slice(1)
        .map(block => ({
          name:text(block.match(/class="dish-title">([^]*?)<\/h3>/)?.[1] || ''),
          detail:text(block.match(/class="dish-additional-info">([^]*?)<\/div>/)?.[1] || ''),
          type:section === 'lemonades' ? 'lemonade' : section === 'tea-coffee' ? undefined : 'cocktail'
        })));
    })),
    read(parkUrl).then(html => drinks('PARK · напитки Самары', parkUrl,
      [...html.matchAll(/<p class="font-display[^"]*leading-snug">([^]*?)<\/p>\s*<p class="mt-0\.5[^"]*">([^]*?)<\/p>/gu)]
        .map(([, name, info]) => ({name:text(name), detail:text(info)}))
        .filter(({detail}) => volumes(detail).length))),
    read(paradiseUrl).then(html => drinks('Парадиз · барная карта Самары', paradiseUrl,
      [...html.matchAll(/class="t812__pricelist-item__title[^"]*"[^>]*>([^]*?)<\/div>/gu)]
        .map(([, label]) => ({name:text(label), detail:text(label)}))
        .filter(({detail}) => volumes(detail).length)))
  ]);
  const unique = new Map();
  for (const item of groups.flat(Infinity)) {
    unique.set(JSON.stringify([item.venue, item.name, item.ml]), item);
  }
  const rows = [...unique.values()];
  if (!rows.length) throw Error('Не удалось прочитать барные карты');
  writeFileSync(join(__dirname,'samara-drinks.js'), 'globalThis.samaraDrinks = ' + JSON.stringify(rows) + ';\n');
  console.log(Object.fromEntries([...new Set(rows.map(x=>x.venue))].map(venue => [venue,rows.filter(x=>x.venue===venue).length])));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
