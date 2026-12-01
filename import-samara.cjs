const {writeFileSync} = require('node:fs');
const {join} = require('node:path');

const sources = [
  {venue: 'Meat Happens BBQ · улица Куйбышева, 86', url: 'https://meathappensbbq.ru/', type: 'meat-happens'},
  {venue: 'Fitmenchef · Ново-Садовая, 4', url: 'https://novosadovaya.fitmenchef.com/', type: 'fitmenchef'},
  {venue: 'Fitmenchef · проспект Металлургов, 12', url: 'https://samara.fitmenchef.com/', type: 'fitmenchef'},
  {venue: 'Папа Джонс · Самара', url: 'https://papajohns.ru/samara/nutrition', type: 'papa'},
  {venue: 'Точка Вкуса · Самара (доставка)', url: 'https://chibbis.ru/samara/restaurant/tochka-vkusa/menu', type: 'chibbis'},
  {venue: 'Ёбидоёби · Самара (доставка)', url: 'https://chibbis.ru/samara/restaurant/yobidoyobi/menu', type: 'chibbis'},
  {venue: 'Skuratov Coffee · Самара', url: 'https://skuratovcoffee.ru/smr/menu', type: 'skuratov'},
  {venue: 'Вкусно — и точка · меню сети', url: 'https://vkusnoitochka.ru/menu', type: 'vkusno'},
  {venue: 'ROSTIC’S · меню Самары', url: 'https://rostics.ru/legal/application1', type: 'rostics'},
  {venue: 'ROSTIC’S · справочник КБЖУ', url: 'https://myfoodmate.ru/calories/restaurants/rostics', type: 'foodmate'},
  {venue: 'Бургер Кинг · справочник КБЖУ', url: 'https://myfoodmate.ru/calories/restaurants/burger-king', type: 'foodmate'},
  {venue: 'Мушмула · Самара (доставка)', url: 'https://mushmula.ru/menu/', type: 'mushmula'},
  ...[
    ['Шашлычный мир', 'shashlychnyy-mir'], ['Тануки', 'tanuki'],
    ['Шашлычный рай', 'shashlychnyy-ray'], ['I Am Pho', 'i-am-pho'], ['Долма', 'dolma'],
    ['Чиполучо', 'chipolucho'], ['Паприка', 'paprika'], ['Огонь & мясо', 'ogon-myaso'],
    ['Шашлык Сити', 'shashlyk-siti'], ['Шашлычный домик', 'shashlychnyy-domik'],
    ['Look In', 'look-in'], ['MYBOX', 'myboxx'], ['Mori Nori', 'mori-nori'],
    ['Мега Вкусно', 'mega-vkusno'], ['Ташир Пицца', 'tashir-pizza']
  ].map(([name, slug]) => ({
    venue: `${name} · Самара (доставка)`,
    url: `https://chibbis.ru/samara/restaurant/${slug}/menu`, type: 'chibbis'
  }))
];
const number = value => Number(value.replace(',', '.'));
const entities = {'amp': '&', 'quot': '"', 'apos': "'", 'nbsp': ' ', 'lt': '<', 'gt': '>'};
const clean = value => value.replace(/<[^>]*>/g, ' ')
  .replace(/&(#\d+|amp|quot|apos|nbsp|lt|gt);/g, (_, code) =>
    code.startsWith('#') ? String.fromCodePoint(Number(code.slice(1))) : entities[code])
  .replace(/\s+/g, ' ').trim();
const picture = html => html.match(/<img\b[^>]*\bsrc="([^"]+)"/iu)?.[1];

function photoUrl(value, base) {
  if (!value) return undefined;
  try {
    const url = new URL(value.replaceAll('&amp;', '&'), base);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch { return undefined; }
}

function parseMenu(html, type) {
  if (type === 'meat-happens') {
    return html.split(/class="menu-item-name"[^>]*>/u).slice(1).map(block => {
      const name = clean(block.split('</div>')[0]);
      const weight = clean(block.match(/class="menu-item-weight">([^<]*)/u)?.[1] || '');
      const fixed = weight.match(/^([\d.,]+)\s*г$/u);
      return {name, grams:fixed ? number(fixed[1]) : null, publishedPortion:weight || undefined,
        photo: picture(block.split(/class="menu-item-image-wrap">/u)[1]?.split('</div>')[0] || '')};
    });
  }
  if (type === 'rostics') {
    const state = JSON.parse(html.match(/window\.__INITIAL_STATE__\s*=\s*({[^]*?})\s*;?\s*<\/script>/)[1]);
    if (state.geoLocation.cityName !== 'Самара') throw Error('Регион меню ROSTIC’S не подтверждён');
    const {products, categories, variants} = state.remoteData.menu.response.value;
    const listed = new Set(categories.main.flatMap(category => category.products).flatMap(id =>
      variants[products[id]?.variantsId]?.products || [id]));
    return [...listed].flatMap(id => {
      const entry = products[id];
      if (!entry?.title || entry.stopList) return [];
      const name = [entry.title, entry.spec].filter(Boolean).join(' · ');
      return [{name, grams:null, publishedPortion:entry.volume?.ml ? `${entry.volume.ml} мл` : undefined}];
    });
  }
  if (type === 'foodmate') {
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/gu)];
    const lists = scripts.flatMap(([, body]) => JSON.parse(body))
      .filter(entry => entry['@type'] === 'ItemList');
    return lists.flatMap(list => list.itemListElement.flatMap(({item}) => {
      const info = item?.nutrition;
      if (!info || /(?:лимонад|морс|латте|капучино|американо|эспрессо|чай|кола|фраппе|сок|напиток|кофе|шейк|лимонейд)/iu.test(item.name)) return [];
      const amount = (value, unit) => {
        const match = String(value).match(new RegExp(`^([\\d.,]+)\\s*${unit}$`, 'i'));
        return match ? number(match[1]) : null;
      };
      const grams = amount(info.servingSize, 'g');
      const portion = [amount(info.calories, 'kcal'), ...['proteinContent','fatContent','carbohydrateContent'].map(key => amount(info[key], 'g'))];
      return grams > 0 && portion.every(Number.isFinite) ? [{name:item.name, grams, portion}] : [];
    }));
  }
  if (type === 'vkusno') {
    const data = JSON.parse(html.match(/id="__NUXT_DATA__">([^]*?)<\/script>/)[1]);
    return data.flatMap(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item) || !('slug' in item) || !('name' in item) || !('size' in item)) return [];
      const name = data[item.name];
      if (typeof name !== 'string' || !name.trim()) return [];
      const amount = typeof data[item.size] === 'string' ? data[item.size].trim() : '';
      const grams = amount.match(/^([\d.,]+)\s*г$/u);
      const dish = {name, grams: grams ? number(grams[1]) : null, publishedPortion: amount || undefined,
        photo:typeof data[item.image] === 'string' ? data[item.image] : undefined};
      if (name === 'Айс Де Люкс Карамель' && dish.grams === 203) {
        dish.portion = [374, 6.5, 8.6, 68];
        dish.nutritionUrl = 'https://tastyandpoint.com/products/deserty-ays-de-lyuks-karamel-9035/';
      }
      return [dish];
    });
  }
  if (type === 'skuratov') {
    return [...html.matchAll(/class="t431__data-part2"[^>]*>([^]*?)<\/div>/gu)].flatMap(([, encoded]) => {
      const decoded = encoded.replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      return decoded.split(/\r?\n/).flatMap(line => {
        const name = line.match(/<strong>([^<]+)<\/strong>/iu)?.[1];
        const info = clean(line);
        const weight = info.match(/Вес:\s*([\d.,]+(?:\s*[–-]\s*[\d.,]+)?)\s*г(?=\s|$)/iu);
        const nutrition = info.match(/К:\s*([\d.,]+)\s*Б:\s*([\d.,]+)\s*г\s*Ж:\s*([\d.,]+)\s*г\s*У:\s*([\d.,]+)\s*г\s*на порцию/iu);
        if (!name || !weight || !nutrition) return [];
        return [{name:clean(name), grams:/^[\d.,]+$/.test(weight[1]) ? number(weight[1]) : null,
          publishedPortion:weight[1]+' г', portion:nutrition.slice(1).map(number)}];
      });
    });
  }
  if (type === 'mushmula') {
    return html.split(/class="b-item__image-wrapper\b/).slice(1).flatMap(block => {
      const name = block.match(/<img[^>]*\balt="([^"]+)"/u)?.[1];
      const weight = clean(block.match(/class="b-item__description-info">([^]*?)<\/span>/u)?.[1] || '')
        .match(/^Вес:\s*([\d.,]+)\s*(г|кг)$/u);
      return name ? [{name:clean(name), grams:weight ? number(weight[1]) * (weight[2] === 'кг' ? 1000 : 1) : null,
        photo:picture(block.split('</a>')[0])}] : [];
    });
  }
  if (type === 'fitmenchef') {
    const blocks = html.split(/class="cat-title"[^>]*>/);
    return blocks.slice(1).map((block, index) => {
      const name = clean(block.split('</a>')[0]);
      const portionText = clean(block).split('В наличии:')[0];
      const weight = portionText.match(/Вес:\s*([\d.,]+)\s*(?:гр|г)\b/iu) ||
        portionText.match(/Вес:\s*([\d.,]+)\s*(?:гр|г)(?=\s|$)/iu);
      const nutrition = portionText.match(/КБЖУ:\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/u);
      const photo = [...blocks[index].matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*\balt="([^"]*)"/gu)]
        .filter(match => clean(match[2]) === name).at(-1)?.[1];
      return {name, grams: weight ? number(weight[1]) : null, photo,
        portion: nutrition ? nutrition.slice(1).map(number) : null};
    });
  }
  if (type === 'papa') {
    return html.split(/<li\b/).flatMap(block => {
      if (!block.includes('ProductCard__button')) return [];
      const name = block.match(/<figure[^>]*>\s*<img[^>]*\balt="([^"]+)"/)?.[1];
      if (!name) return [];
      const lines = clean(block.split('</li>')[0]);
      const weights = [...lines.matchAll(/Масса\s*:\s*([\d.,]+)\s*г(?=\s|$)/gu)];
      return weights.map((weight, index) => {
        const detail = lines.slice(weight.index, weights[index + 1]?.index);
        const size = lines.slice(weights[index - 1]?.index || 0, weight.index).match(/(\d+)\s*см(?:\s*,?\s*(тонкое|традиционное)[^,]*)?\s*$/iu);
        const nutrition = detail.match(/Пищевая ценность на 100\s*г\s*:\s*([\d.,]+)\s*г\s*Белки\s*([\d.,]+)\s*г\s*Жиры\s*([\d.,]+)\s*г\s*Углеводы\s*([\d.,]+)\s*ккал/iu);
        const grams = number(weight[1]);
        return {
          name: clean(name) + (weights.length > 1 ? ` · ${size?.[1] ? size[1] + ' см, ' : ''}${grams} г` : ''),
          grams,
          photo:picture(block.match(/<figure[^>]*>[^]*?<\/figure>/u)?.[0] || ''),
          per100: nutrition ? [nutrition[4], ...nutrition.slice(1, 4)].map(number) : null
        };
      });
    });
  }
  return html.split(/<div class="eT_uM"\b|<div class="eT_uM"(?=\s)/gu).slice(1).flatMap(block => {
    const matchLabel = block.match(/<div class="eT_uT">([^<]+)(?:<span class="eT_uW">([^<]+)<\/span>)?/u);
    if (!matchLabel) return [];
    const [, label, weight] = matchLabel;
    const match = clean(weight || '').match(/^([\d.,]+)\s*(г|кг)$/iu);
    const photo = picture(block.match(/<picture\b[^]*?<\/picture>/u)?.[0] || '');
    return [{name: clean(label), grams: match ? number(match[1]) * (match[2] === 'кг' ? 1000 : 1) : null, photo}];
  });
}

async function main() {
  async function read(url) {
    const response = await fetch(url, {signal: AbortSignal.timeout(25000)});
    if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
    return response.text();
  }
  async function collect(source) {
    const html = await read(source.url);
    let parsed = parseMenu(html, source.type);
    if (source.type === 'mushmula') {
      const paths = [...new Set([...html.matchAll(/href="(\/menu\/[a-z0-9_-]+\/)"/gi)].map(match => match[1]))];
      for (let offset = 0; offset < paths.length; offset += 4) {
        const sections = await Promise.all(paths.slice(offset, offset + 4).map(async path => {
          const url = new URL(path, source.url).href;
          try { return parseMenu(await read(url), source.type).map(dish => ({...dish, url})); }
          catch (error) { console.warn(error.message); return []; }
        }));
        parsed.push(...sections.flat());
      }
    }
    const foods = new Map();
    for (const dish of parsed) {
      if (!dish.name || dish.name.length > 180) continue;
      const key = JSON.stringify([dish.name, dish.grams, dish.publishedPortion, dish.per100, dish.portion]);
      foods.set(key, {...dish, photo:photoUrl(dish.photo, dish.url || source.url), venue: source.venue, url: dish.url || source.url});
    }
    if (!foods.size) throw Error(`${source.venue}: no menu entries`);
    console.log(source.venue, foods.size, [...foods.values()].filter(food => food.per100 || food.portion).length);
    return [...foods.values()];
  }
  require('./samara-catalog');
  const groups = [];
  for (let offset = 0; offset < sources.length; offset += 5) {
    groups.push(...await Promise.all(sources.slice(offset, offset + 5).map(async source => {
      try { return await collect(source); }
      catch (error) {
        console.warn(source.venue, error.message);
        return globalThis.samaraDishes.filter(dish => dish.venue === source.venue);
      }
    })));
  }
  writeFileSync(join(__dirname, 'samara-catalog.js'), 'globalThis.samaraDishes = ' + JSON.stringify(groups.flat()) + ';\n');
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
else module.exports = {parseMenu};
