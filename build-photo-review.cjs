const {writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {archive} = require('./archive-menu-photos.cjs');
require('./samara-menu-snapshot');
require('./samara-photo-files');

const normalize = s => s.toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const generated = new Map([
  'Топпинг к пюре: лук фри и зеленый лук',
  'Топпинг к пюре: хлопья чили с говяжьим беконом',
  'Топпинг к пюре: цедра лайма с соком',
  'Топпинг к пюре: халапеньо с пармезаном',
  'Топпинг к пюре: трюфель и пармезан',
  '+ корочка к стейку перечная / с травами',
  'ШОКОЛАДНОЕ ПЕЧЕНЬЕ','ОВСЯНОЕ ПЕЧЕНЬЕ','АРАХИСОВОЕ ПЕЧЕНЬЕ'
].map((name,index) => [normalize(name),index]));

function drinkIllustration(dish) {
  if (!dish.drink) return null;
  const name = normalize(dish.name);
  const section = new URL(dish.url).pathname.split('/').filter(Boolean).at(-1);
  const barIndex = section === 'beer' || /^(helles|brew kriek|пшеничное|ирландский stout)|\b(?:lager|stout|ipa|pilsner)\b/iu.test(name) ? 2
    : ['aperitifs','cognac','whisky','vodka'].includes(section) ? 3
      : section === 'wines' && /красн|каберне|мерло|пино нуар/u.test(name) ? 0
        : section === 'wines' && /белое|шардоне|рислинг|пино гриджо/u.test(name) ? 1 : null;
  if (barIndex !== null) return {kind:'category',file:'bar-review-atlas.png',index:barIndex,columns:2};
  const index = /кофе|эспрессо|капучино|латте|американо|флэт|раф|какао|моккачино|горячий шоколад|^чай/u.test(name) ? 0
    : /лимонад|^мохито/u.test(name) || dish.drink === 'lemonade' ? 1
      : /минеральная вода|^вода|borjomi|бон аква/u.test(name) ? 3
        : (dish.drink === 'cocktail' && ['cocktails','branded'].includes(section)) || /ко?ктейл|матча тоник|матча бамбл/u.test(name) ? 2 : null;
  return index === null ? null : {kind:'category',file:'drinks-atlas.png',index,columns:2};
}

async function rosticsImages() {
  const url = 'https://rostics.ru/legal/application1';
  const response = await fetch(url,{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error(`ROSTIC’S HTTP ${response.status}`);
  const state = JSON.parse((await response.text()).match(/window\.__INITIAL_STATE__\s*=\s*({[^]*?})\s*;?\s*<\/script>/)[1]);
  if (state.geoLocation.cityName !== 'Самара') throw Error('Регион меню ROSTIC’S не подтверждён');
  const options = new Map();
  for (const entry of Object.values(state.remoteData.menu.response.value.products)) {
    if (!entry.title || !/^[0-9a-f-]{36}-\d+$/i.test(entry.image || '')) continue;
    const name = normalize([entry.title,entry.spec].filter(Boolean).join(' '));
    if (!options.has(name)) options.set(name,new Set());
    options.get(name).add('https://s82079.cdn.ngenix.net/' + entry.image);
  }
  return new Map([...options].filter(([,urls])=>urls.size===1).map(([name,urls])=>[name,[...urls][0]]));
}

async function main() {
  const saved = new Map(samaraPhotoFiles.files);
  const queue = samaraMenuSnapshot.positions.flatMap((dish,index) =>
    saved.has(dish.photo) ? [] : [{id:index+1,dish}]);
  const images = await rosticsImages().catch(error => { console.warn(error.message); return new Map(); });
  const checked = new Map();
  let next = 0;
  await Promise.all(Array.from({length:8},async () => {
    while (next < queue.length) {
      const item = queue[next++];
      const {dish} = item;
      const official = dish.venue.startsWith('ROSTIC’S') ? images.get(normalize(dish.name)) : null;
      const url = dish.photo || official;
      if (url) {
        if (!checked.has(url)) checked.set(url,archive(url).catch(() => null));
        const file = await checked.get(url);
        if (file) item.candidate = {kind:'source',file,url,
          menu: official && !dish.photo ? 'https://rostics.ru/legal/application1' : dish.url};
      }
      if (!item.candidate && generated.has(normalize(dish.name))) item.candidate = {
        kind:'generated',file:'menu-review-atlas.png',index:generated.get(normalize(dish.name)),columns:3
      };
      if (!item.candidate) item.candidate = drinkIllustration(dish);
    }
  }));
  const counts = Object.create(null);
  for (const item of queue) {
    const key = item.candidate?.kind || 'missing';
    counts[key] = (counts[key] || 0) + 1;
  }
  writeFileSync(join(__dirname,'samara-photo-review.js'),
    'globalThis.samaraPhotoReview = ' + JSON.stringify({queue,counts}) + ';\n');
  console.log(JSON.stringify({total:queue.length,counts}));
}
main().catch(error => { console.error(error); process.exitCode=1; });
