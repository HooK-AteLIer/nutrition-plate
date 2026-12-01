const {writeFileSync} = require('node:fs');
const {join} = require('node:path');
require('./samara-catalog');

const categories = ['Рестораны', 'Кафе', 'Кофейни', 'Кондитерские'];
const districts = ['Железнодорожный', 'Кировский', 'Красноглинский', 'Куйбышевский',
  'Ленинский', 'Октябрьский', 'Промышленный', 'Самарский', 'Советский'];
const normalize = text => text.toLowerCase().replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const districtAddress = /^(?:Россия,\s*)?Самара,/u;

async function main() {
  const jobs = categories.flatMap(category => ['', ...districts].map(district => ({category, district})));
  jobs.push({category:'Кофейни', district:'', query:'Cup-Cup Московское шоссе Самара',
    accepts: item => /^cup[ -]cup$/i.test(item.title) && /Московское шоссе/iu.test(item.fullAddress)});
  const networks = [
    ['Вкусно — и точка', ['Вкусно — и точка'], 'https://vkusnoitochka.ru/'],
    ['KFC / ROSTIC’S', ['KFC', 'Ростикс', 'ROSTICS'], 'https://rostics.ru/'],
    ['Бургер Кинг', ['Бургер Кинг'], 'https://burgerkingrus.ru/']
  ];
  for (const [network, queries] of networks) {
    jobs.push(...queries.map(query => ({category:'Сети фастфуда', district:'', network, query})));
  }
  jobs.push(...[...new Set(globalThis.samaraDishes.map(dish => dish.venue.split(' · ')[0]))]
    .map(query => ({category:'Сверка меню приложения', district:'', query})));
  const searches = [];
  const places = new Map();
  let next = 0;
  await Promise.all(Array.from({length: 4}, async () => {
    while (next < jobs.length) {
      const {category, district, network, query: brandQuery, accepts} = jobs[next++];
      const query = brandQuery || (district ? `${category}, ${district} район, Самара` : category);
      const url = 'https://yandex.ru/maps/51/samara/search/' + encodeURIComponent(query) + '/';
      try {
        const response = await fetch(url, {signal: AbortSignal.timeout(15000)});
        if (!response.ok) throw Error(`HTTP ${response.status}`);
        const html = await response.text();
        const state = html.match(/<script type="application\/json" class="state-view">([^]*?)<\/script>/);
        const result = state && JSON.parse(state[1]).stack.find(panel => Array.isArray(panel.results?.items))?.results;
        if (!result) throw Error('Выдача не получена');
        const items = result.items.filter(item => item.type === 'business' && item.id &&
          districtAddress.test(item.fullAddress || '') && item.status === 'open' && (!accepts || accepts(item)));
        searches.push({category, district, query, url, returned:result.items.length, cityOpen:items.length, totalShown:result.totalResultCount});
        for (const item of items) {
          const title = normalize(item.title);
          const matchesNetwork = network && networks.find(([label]) => label === network)[1].some(alias =>
            title.replaceAll(' ', '').includes(normalize(alias).replaceAll(' ', '')));
          if ((network && !matchesNetwork) || (category === 'Сверка меню приложения' && title !== normalize(query))) continue;
          const record = places.get(item.id) || {
            id:item.id, name:item.title, address:item.fullAddress,
            categories:item.categories?.map(entry => entry.name) || [],
            url:`https://yandex.ru/maps/org/${item.id}/`,
            websites:(item.urls || []).filter(url => /^https?:\/\//.test(url)), foundBy:[], chains:[]
          };
          if (!record.foundBy.includes(category)) record.foundBy.push(category);
          if (matchesNetwork && !record.chains.includes(network)) record.chains.push(network);
          places.set(item.id,record);
        }
      } catch(error) {
        searches.push({category, district, query, url, error:error.message});
      }
    }
  }));

  const menus = new Map();
  for (const dish of globalThis.samaraDishes) {
    const entry = menus.get(dish.venue) || {venue:dish.venue,url:dish.url,dishes:0,withWeight:0,withNutrition:0};
    entry.dishes++;
    if (dish.grams) entry.withWeight++;
    if (dish.per100 || dish.portion) entry.withNutrition++;
    menus.set(dish.venue,entry);
  }
  const venues = [...places.values()].map(place => {
    const name = normalize(place.name);
    const address = normalize(place.address);
    const matches = [...menus.values()].filter(menu => normalize(menu.venue.split(' · ')[0]) === name);
    const exact = matches.find(menu => {
      const suffix = menu.venue.split(' · ')[1];
      return suffix && /\d/.test(suffix) && address.includes(normalize(suffix));
    });
    return {...place, menu:exact || null, relatedMenus:exact ? [] : matches};
  }).sort((a,b) => a.name.localeCompare(b.name,'ru') || a.address.localeCompare(b.address,'ru'));
  searches.sort((a,b) => a.category.localeCompare(b.category,'ru') || a.district.localeCompare(b.district,'ru'));
  writeFileSync(join(__dirname,'samara-audit-data.js'), 'globalThis.samaraAudit = ' +
    JSON.stringify({searches,venues,menus:[...menus.values()], networks}) + ';\n');
  console.log(JSON.stringify({queries:searches.length,failed:searches.filter(s=>s.error).length,
    uniqueAddresses:venues.length,exactMatches:venues.filter(v=>v.menu).length,
    relatedMatches:venues.filter(v=>v.relatedMenus.length).length,
    byCategory:Object.fromEntries(categories.map(c=>[c,venues.filter(v=>v.foundBy.includes(c)).length])),
    byChain:Object.fromEntries(networks.map(([c])=>[c,venues.filter(v=>v.chains.includes(c)).length]))}));
}

main().catch(error => { console.error(error); process.exitCode=1; });
