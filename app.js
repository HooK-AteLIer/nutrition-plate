const $ = id => document.getElementById(id);
const round = value => value.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
const normalize = value => value.toLowerCase().replaceAll('ё', 'е').trim();
const searchTerms = [
  ['яблок', 'apple'], ['банан', 'banana'], ['груш', 'pear'], ['морков', 'carrot'],
  ['огур', 'cucumber'], ['томат|помидор', 'tomato'], ['капуст', 'cabbage'], ['свекл', 'beet'],
  ['картоф', 'potato'], ['фасол', 'bean'], ['чечевиц', 'lentil'], ['греч', 'buckwheat'],
  ['^рис$', 'rice'], ['овсян', 'oat'], ['макарон', 'pasta'], ['пшен', 'wheat'],
  ['хлеб', 'bread'], ['куриц|курин', 'chicken'], ['индей', 'turkey'], ['говядин', 'beef'],
  ['свинин', 'pork'], ['баран', 'lamb'], ['лосос|семг', 'salmon'], ['треск', 'cod'],
  ['тун', 'tuna'], ['кревет', 'shrimp'], ['^яй', 'egg'], ['молок', 'milk'], ['кефир', 'kefir'],
  ['творог', 'cottage cheese'], ['йогурт', 'yogurt'], ['^сыр$', 'cheese'], ['сметан', 'sour cream'],
  ['^борщ', 'borscht'], ['^суп', 'soup'], ['салат', 'salad'], ['пельмен', 'dumpling'],
  ['сырой|сырая|сырое', 'raw'], ['варен', 'cooked'], ['запеч', 'baked'],
  ['жарен', 'fried'], ['сух', 'dry'], ['^бел', 'white'], ['грудк', 'breast']
].map(([pattern, term]) => [new RegExp(pattern), term]);

function matchesFood(name, words) {
  const tokens = name.split(/[^\p{L}\p{N}]+/u);
  return words.every(word => {
    if (tokens.some(token => token === word || (word.length >= 4 && token.startsWith(word)))) return true;
    const term = searchTerms.find(([pattern]) => pattern.test(word))?.[1];
    return term && new RegExp(`\\b${term}(?:s|es)?\\b`).test(name);
  });
}
const keys = ['kcal', 'p', 'f', 'c'];
const catalog = [
  ['Яблоко, сырое',52,.26,.17,13.81], ['Банан',89,1.09,.33,22.84],
  ['Груша',57,.36,.14,15.23], ['Апельсин',47,.94,.12,11.75],
  ['Клубника',32,.67,.3,7.68], ['Виноград',69,.72,.16,18.1],
  ['Авокадо',160,2,14.66,8.53], ['Огурец',15,.65,.11,3.63],
  ['Помидор (томат)',18,.88,.2,3.89], ['Морковь, сырая',41,.93,.24,9.58],
  ['Капуста белокочанная',25,1.28,.1,5.8], ['Брокколи, сырая',34,2.82,.37,6.64],
  ['Картофель варёный',87,1.87,.1,20.13], ['Свёкла варёная',44,1.68,.18,9.96],
  ['Рис белый варёный',130,2.69,.28,28.17], ['Рис белый сухой',365,7.13,.66,80],
  ['Гречка варёная',92,3.38,.62,19.94], ['Гречка сухая',346,11.73,2.71,74.95],
  ['Овсяные хлопья сухие',379,13.15,6.52,67.7], ['Макароны варёные',158,5.8,.93,30.86],
  ['Киноа варёная',120,4.4,1.92,21.3], ['Чечевица варёная',116,9.02,.38,20.13],
  ['Нут варёный',164,8.86,2.59,27.42], ['Хлеб ржаной',259,8.5,3.3,48.3],
  ['Куриная грудка запечённая',165,31.02,3.57,0], ['Куриная грудка сырая',120,22.5,2.62,0],
  ['Яйцо варёное',155,12.58,10.61,1.12], ['Лосось запечённый',206,22.1,12.35,0],
  ['Креветки варёные',99,24,.28,.2], ['Молоко 3,25%',61,3.15,3.25,4.8],
  ['Йогурт натуральный',61,3.47,3.25,4.66], ['Сыр чеддер',403,22.87,33.31,3.37],
  ['Масло сливочное',717,.85,81.11,.06], ['Масло оливковое',884,0,100,0],
  ['Миндаль',579,21.15,49.93,21.55], ['Грецкий орех',654,15.23,65.21,13.71],
  ['Мёд',304,.3,0,82.4], ['Сахар',387,0,0,100]
].map(([name,kcal,p,f,c]) => ({name,kcal,p,f,c,source:'Справочное значение'}));

function totals(rows) {
  const result = {weight: 0, volume: 0, kcal: 0, p: 0, f: 0, c: 0};
  for (const {food, grams} of rows) {
    result[food.unit === 'ml' ? 'volume' : 'weight'] += grams;
    for (const key of keys) {
      result[key] = result[key] === null || food[key] === null
        ? null : result[key] + food[key] * grams / 100;
    }
  }
  return result;
}

function setManualNutrient(entry, key, value) {
  entry.manualNutrition = {...entry.manualNutrition};
  if (value === null) delete entry.manualNutrition[key];
  else entry.manualNutrition[key] = value;
}

function nutritionFood(entry) {
  return {...entry.food, ...entry.manualNutrition};
}

function restaurantFood(dish) {
  const volume = dish.publishedPortion?.match(/^([\d.,]+)\s*мл$/iu);
  const ml = dish.ml ?? (volume ? Number(volume[1].replace(',', '.')) : null);
  const unit = dish.drink || ml ? 'ml' : 'g';
  const amount = unit === 'ml' ? ml : dish.grams;
  const values = dish.per100 ?? (dish.portion && dish.grams
    ? dish.portion.map(value => value * 100 / dish.grams) : null);
  const [kcal, p, f, c] = values || [null, null, null, null];
  return {...dish, source: dish.venue, ml, unit, amount, kcal, p, f, c};
}

const atlasFoods = new Map([
  'Яблоко, сырое', 'Банан', 'Груша', 'Апельсин', 'Клубника', 'Виноград',
  'Авокадо', 'Огурец', 'Помидор (томат)', 'Морковь, сырая', 'Капуста белокочанная', 'Брокколи, сырая',
  'Картофель варёный', 'Свёкла варёная', 'Рис белый варёный', 'Гречка варёная', 'Овсяные хлопья сухие', 'Макароны варёные',
  'Киноа варёная', 'Чечевица варёная', 'Нут варёный', 'Хлеб ржаной', 'Куриная грудка запечённая', 'Куриная грудка сырая',
  'Яйцо варёное', 'Лосось запечённый', 'Креветки варёные', 'Молоко 3,25%', 'Йогурт натуральный', 'Сыр чеддер',
  'Масло сливочное', 'Масло оливковое', 'Миндаль', 'Грецкий орех', 'Мёд', 'Сахар'
].map((name, index) => [name, index]));
const champignonIds = new Set([168434, 168537, 168557, 169251, 169252, 169253, 169402]);
const boiledPotatoIds = new Set([
  170114, 170438, 170440, 170520, 2709385, 2709386, 2709387, 2709388,
  2709389, 2709390, 2709391, 2709392
]);
const atlasUsdaNames = new Map([
  [173944, 'Банан'], [169118, 'Груша'], [169097, 'Апельсин'], [167762, 'Клубника'],
  [171705, 'Авокадо'], [168409, 'Огурец'], [170393, 'Морковь, сырая'],
  [169975, 'Капуста белокочанная'], [170379, 'Брокколи, сырая'], [169146, 'Свёкла варёная'],
  [168935, 'Рис белый варёный'], [169753, 'Рис белый варёный'], [170686, 'Гречка варёная'],
  [168917, 'Киноа варёная'], [172421, 'Чечевица варёная'], [175254, 'Чечевица варёная'],
  [172684, 'Хлеб ржаной'], [171284, 'Йогурт натуральный'], [173414, 'Сыр чеддер'],
  [173410, 'Масло сливочное'], [171413, 'Масло оливковое'], [170567, 'Миндаль'],
  [170187, 'Грецкий орех'], [169640, 'Мёд'], [169655, 'Сахар']
]);

function isWarmShrimpSalad(food) {
  return food.venue === 'Meat Happens BBQ · улица Куйбышева, 86' &&
    normalize(food.name) === 'теплый салат с креветками гриль и печеной тыквой';
}

function isBeer(food) {
  const name = normalize(food.name);
  return /(?:^|[^\p{L}])пиво(?:$|[^\p{L}])/u.test(name) && !name.includes('корневое')
    || food.unit === 'ml' && /^(?:helles|brew kriek|пшеничное|ирландский stout)\b|\b(?:lager|stout|ipa|pilsner)\b/u.test(name);
}

function foodArtwork(food) {
  if (isBeer(food)) return {drinkIndex:2, beer:true};
  if (isWarmShrimpSalad(food)) {
    return {file:globalThis.warmShrimpSaladPhoto || 'menu-photo-files/17ac61009b03ad1c48d72299cc2041c2.webp',
      fallback:food.photo || 'https://meathappensbbq.ru/wp-content/uploads/2026/09/Тёплый-салат-с-креветками-гриль-и-печёной-тыквой-600x600.webp'};
  }
  if (food.unit === 'ml') {
    const name = normalize(food.name);
    const index = /кофе|капучино|латте|эспрессо|американо|флэт|раф|какао|^чай/u.test(name) ? 0
      : /лимонад|мохито|цитрус|лимон|содовая/u.test(name) || food.drink === 'lemonade' ? 1
        : food.drink === 'cocktail' || /коктейл|джин|виски|ром |вино/u.test(name) ? 2 : 3;
    return {drinkIndex:index};
  }
  if (food.venue === 'Вкусно — и точка · меню сети' && food.name === 'Айс Де Люкс Карамель' && food.grams === 203) {
    return {file: 'ice-deluxe-caramel.png'};
  }
  if (boiledPotatoIds.has(food.id) || food.name === 'Картофель варёный') {
    return {file: 'potato-boiled.png'};
  }
  if (food.id === 172233 || /^(?:укроп свежий|свежий укроп|укроп)$/iu.test(food.name)) {
    return {file: 'dill-fresh.png'};
  }
  if (champignonIds.has(food.id) || /^шампиньон(?:ы)?(?:$|[ ,])/iu.test(food.name)) {
    return {file: 'champignons.png'};
  }
  if ((food.source === 'Справочное значение' && food.name === 'Рис белый сухой') ||
      (food.source === 'USDA SR Legacy' && /^Rice, white, .*\b(?:raw|uncooked)\b/i.test(food.originalName || food.name))) {
    return {file: 'white-rice-dry.png'};
  }
  if (food.source === 'Справочное значение' && food.name === 'Куриная грудка запечённая') {
    return {file: 'chicken-breast-roasted.png'};
  }
  if ((food.source === 'Справочное значение' && food.name === 'Гречка сухая') ||
      food.id === 170685) {
    return {file: 'buckwheat-dry.png'};
  }
  const index = atlasFoods.get(food.source === 'Справочное значение'
    ? food.name : atlasUsdaNames.get(food.id));
  return index === undefined ? null : {index};
}

function portionSize(grams, count, radius) {
  const weight = Math.max(1, Number(grams) || 100);
  const scale = Math.min(1.22, Math.max(0.72, Math.pow(weight / 100, 0.23)));
  if (count === 1) return Math.min(79, 70 * scale);
  return Math.min((49 - radius) * 1.7, 66 * scale / Math.sqrt(count));
}

function servedBesidePlate(food) {
  return isWarmShrimpSalad(food) || isBeer(food) || food.unit === 'ml' || /^(?:айс де люкс|мак\s*флурри|молоко|йогурт)(?:$|[ ,])/iu.test(food.name);
}

if (typeof module !== 'undefined') module.exports = {totals, catalog, foodArtwork, matchesFood, portionSize, restaurantFood, setManualNutrient, nutritionFood};
if (typeof document !== 'undefined') start();

function start() {
  const cupCupMenu = globalThis.cupCupMenu;
  const archivedPhotos = new Map(globalThis.samaraPhotoFiles?.files || []);
  const restaurants = [...(globalThis.samaraDishes || []), ...(globalThis.samaraDrinks || []), ...(cupCupMenu?.dishes || [])].map(restaurantFood);
  const venues = [...new Set(restaurants.map(food => food.venue))];
  const addresses = new Map((globalThis.samaraAudit?.venues || []).map(venue => [`address:${venue.id}`, venue]));
  $('samara-option').textContent = `Рестораны Самары · ${round(restaurants.length)} позиций`;
  const menuOptions = document.createElement('optgroup');
  menuOptions.label = `Собранные меню (${venues.length})`;
  for (const venue of venues) menuOptions.append(new Option(venue, venue));
  const addressOptions = document.createElement('optgroup');
  addressOptions.label = `Адреса из реестра (${addresses.size})`;
  for (const [key, venue] of addresses) addressOptions.append(new Option(`${venue.name} · ${venue.address.replace(/^Самара, /, '')}`, key));
  $('venue').append(menuOptions, addressOptions);
  const russianNames = globalThis.usdaRussianNames || new Map();
  const imported = (globalThis.usdaFoods || []).map(food => ({
    ...food,
    originalName: food.name,
    name: russianNames.get(food.name) || food.name
  }));
  const importedById = new Map(imported.map(food => [food.id, food]));
  const searchable = imported.map(food => ({
    food, searchName: normalize(`${food.name} ${food.originalName}`)
  }));
  const allFoods = [...catalog, ...imported];
  const artworkCount = allFoods.filter(foodArtwork).length;
  function foodVisual(artwork) {
    const visual = document.createElement(artwork?.file ? 'img' : 'span');
    visual.setAttribute('aria-hidden', 'true');
    if (artwork?.file) {
      visual.className = 'food-cutout';
      visual.alt = '';
      visual.src = artwork.file;
      if (artwork.fallback) {
        visual.addEventListener('error', () => {visual.src = artwork.fallback;}, {once:true});
      }
    } else if (artwork.drinkIndex !== undefined) {
      visual.className = 'drink-sprite';
      if (artwork.beer) visual.classList.add('drink-sprite--beer');
      visual.style.backgroundPosition = `${artwork.drinkIndex % 2 * 100}% ${Math.floor(artwork.drinkIndex / 2) * 100}%`;
    } else if (artwork) {
      visual.className = 'food-sprite';
      visual.style.backgroundPosition = `${artwork.index % 6 * 20}% ${Math.floor(artwork.index / 6) * 20}%`;
    }
    return visual;
  }

  let plate = [];
  let online = [];
  let revision = 0;
  let lastSearch = 0;
  let visibleMatches = 100;
  let reviewPage = 0;
  try {
    const saved = JSON.parse(localStorage.getItem('nutrition-plate-v1'));
    if (Array.isArray(saved)) plate = saved.filter(entry =>
      typeof entry?.food?.name === 'string' &&
      keys.every(key => entry.food[key] === null || Number.isFinite(entry.food[key])) &&
      typeof entry.grams === 'string'
    );
  } catch {}
  plate = plate.map(entry => {
    const localized = importedById.get(entry.food.id);
    if (entry.food.venue && entry.food.kcal === null) {
      const latest = restaurants.find(food => food.venue === entry.food.venue &&
        food.name === entry.food.name && food.grams === entry.food.grams && food.kcal !== null);
      if (latest) return {...entry, food:latest};
    }
    return localized ? {...entry, food: {...entry.food, name: localized.name, originalName: localized.originalName}} : entry;
  });

  function save() {
    try { localStorage.setItem('nutrition-plate-v1', JSON.stringify(plate)); } catch {}
  }

  function add(food) {
    plate.push({food, grams: food.venue ? String(food.amount ?? '') : '100'});
    save();
    renderPlate();
    $('ingredients').lastElementChild.querySelector('.portion-amount').focus();
  }

  function row(name, subtitle) {
    const item = document.createElement('li');
    const label = document.createElement('div');
    label.textContent = name;
    const detail = document.createElement('small');
    detail.textContent = subtitle;
    label.append(detail);
    item.append(label);
    return {item, detail};
  }

  function button(title, label, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = title;
    element.setAttribute('aria-label', label);
    element.addEventListener('click', action);
    return element;
  }

  function renderCatalog() {
    const query = normalize($('query').value);
    const words = query.split(/\s+/);
    const isSamara = $('catalog-mode').value === 'samara';
    $('query').placeholder = isSamara ? 'Поиск по меню' : 'Например, рис или яблоко';
    $('query').setAttribute('aria-label', isSamara ? 'Поиск по меню' : 'Название продукта');
    $('samara-controls').hidden = !isSamara;
    $('online').hidden = isSamara;
    $('review-controls').hidden = isSamara;
    if (isSamara) {
      const selectedVenue = $('venue').value;
      const address = addresses.get(selectedVenue);
      const referenceMenu = cupCupMenu && address && !address.menu &&
        /^cup[ -]cup$/i.test(address.name) && /Московское шоссе/iu.test(address.address) ? cupCupMenu : null;
      const menuVenue = address ? address.menu?.venue ?? referenceMenu?.venue : selectedVenue;
      const status = $('venue-status');
      status.replaceChildren();
      status.hidden = !address;
      if (address) {
        status.append(address.menu ? 'Меню подтверждено по адресу. ' : referenceMenu
          ? `Показано меню CUP CUP с адреса ${referenceMenu.sourceAddress}. Наличие в выбранном филиале не подтверждено. `
          : 'Меню по этому адресу пока не подтверждено. ');
        for (const menu of address.relatedMenus) {
          status.append(button(menu.venue, `Открыть меню: ${menu.venue}`, () => {
            $('venue').value = menu.venue;
            renderCatalog();
          }), ' ');
        }
        const map = document.createElement('a');
        map.href = address.url;
        map.textContent = 'Карточка на Яндекс Картах';
        status.append(map);
        if (!menuVenue && address.websites?.length) {
          const site = document.createElement('a');
          site.href = address.websites[0];
          site.textContent = 'Сайт заведения';
          status.append(' · ', site);
        }
      }
      const onlyNutrition = $('samara-nutrition').checked;
      const onlyDrinks = $('samara-drinks-only').checked;
      const results = restaurants.filter(food => (!selectedVenue || food.venue === menuVenue) &&
        (!onlyDrinks || food.unit === 'ml') &&
        (!onlyNutrition || food.kcal !== null || food.portion) &&
        words.every(word => normalize(`${food.name} ${food.venue}`).includes(word)));
      $('review-pages').hidden = true;
      const displayed = selectedVenue ? results : results.slice(0, visibleMatches);
      $('more').hidden = displayed.length === results.length;
      $('local-count').textContent = results.length
        ? `Показано ${round(displayed.length)} из ${round(results.length)} позиций`
        : address && !menuVenue ? '' : onlyNutrition ? 'По текущему фильтру блюд с КБЖУ нет' : 'Блюда не найдены';
      replaceCatalog(displayed);
      return;
    }
    const local = catalog.filter(food => words.every(word => normalize(food.name).includes(word)));
    const matches = words[0] ? searchable.filter(({searchName}) => matchesFood(searchName, words)) : [];
    const reviewMode = $('art-review').value;
    if (reviewMode) {
      const candidates = query ? [...local, ...matches.map(({food}) => food)] : allFoods;
      const reviewed = candidates.filter(food =>
        reviewMode === 'all' || Boolean(foodArtwork(food)) === (reviewMode === 'illustrated')
      );
      const pageSize = 50;
      const start = reviewPage * pageSize;
      $('local-count').textContent = reviewed.length
        ? `${round(start + 1)}–${round(Math.min(start + pageSize, reviewed.length))} из ${round(reviewed.length)}`
        : 'Нет подходящих позиций';
      $('more').hidden = true;
      $('review-pages').hidden = reviewed.length <= pageSize;
      $('review-prev').disabled = reviewPage === 0;
      $('review-next').disabled = start + pageSize >= reviewed.length;
      replaceCatalog(reviewed.slice(start, start + pageSize), true);
      return;
    }
    $('review-pages').hidden = true;
    const score = ({food}) => {
      const name = normalize(food.name);
      return (name === query ? 0 : name.startsWith(query + ' ') || name.startsWith(query + ',') ? 1 : 2)
        * 1000 + name.length;
    };
    matches.sort((a, b) => score(a) - score(b));
    $('local-count').textContent = words[0]
      ? local.length + matches.length
        ? `Найдено в справочнике: ${round(local.length + matches.length)}`
        : 'В справочнике ничего не найдено. Попробуйте онлайн-поиск или добавьте продукт вручную.'
      : `${round(catalog.length + imported.length)} позиций в справочнике`;
    $('more').hidden = matches.length <= visibleMatches;
    replaceCatalog([...local, ...online, ...matches.slice(0, visibleMatches).map(({food}) => food)]);
  }

  function replaceCatalog(foods, showArtworkStatus = false) {
    $('catalog').replaceChildren(...foods.map(food => {
      const nutrition = food.kcal === null ? (food.portion ? 'КБЖУ на порцию' : 'КБЖУ нет в каталоге') : `${round(food.kcal)} ккал / 100 г`;
      const serving = food.venue ? (food.amount ? `${round(food.amount)} ${food.unit === 'ml' ? 'мл' : 'г'} порция · `
        : food.publishedPortion ? `Порция ${food.publishedPortion} · ` : 'Вес порции не указан · ') : '';
      const {item} = row(food.name, `${serving}${nutrition} · ${food.source}`);
      const figure = document.createElement('span');
      figure.className = 'food-icon';
      figure.setAttribute('aria-hidden', 'true');
      const artwork = foodArtwork(food);
      if (food.photo && food.venue) {
        const photo = document.createElement('img');
        photo.alt = '';
        photo.width = 52;
        photo.height = 52;
        photo.loading = 'lazy';
        photo.style.objectFit = 'cover';
        photo.style.borderRadius = '8px';
        photo.addEventListener('error', () => {
          if (photo.getAttribute('src') !== food.photo) photo.src = food.photo;
          else photo.remove();
        });
        photo.src = archivedPhotos.get(food.photo) || food.photo;
        item.prepend(photo);
      } else if (artwork) {
        figure.append(foodVisual(artwork));
        item.prepend(figure);
      }
      if (food.venue && !artwork) item.querySelector('small').append(' · Без изображения на тарелке');
      if (showArtworkStatus) {
        item.querySelector('small').append(artwork ? ' · Есть иллюстрация' : ' · Нужна иллюстрация');
      }
      if (food.id && food.source.startsWith('USDA')) {
        const source = document.createElement('a');
        source.href = `https://fdc.nal.usda.gov/food-details/${food.id}/nutrients`;
        source.target = '_blank';
        source.rel = 'noopener noreferrer';
        source.textContent = 'Карточка USDA';
        item.querySelector('small').append(' · ', source);
        source.title = food.originalName;
      }
      if (food.venue) {
        const source = document.createElement('a');
        source.href = food.url;
        source.target = '_blank';
        source.rel = 'noopener noreferrer';
        source.textContent = 'Меню';
        item.querySelector('small').append(' · ', source);
        if (food.portion || food.per100) {
          const values = food.portion || food.per100;
          const detail = document.createElement('small');
          const [kcal, p, f, c] = values;
          detail.textContent = `${food.portion ? 'На порцию' : 'На 100 г'} · ${round(kcal)} ккал · Б ${round(p)} · Ж ${round(f)} · У ${round(c)} г`;
          if (food.nutritionUrl) {
            const reference = document.createElement('a');
            reference.href = food.nutritionUrl;
            reference.target = '_blank';
            reference.rel = 'noopener noreferrer';
            reference.textContent = 'Справочник КБЖУ';
            detail.append(' · ', reference);
          }
          item.querySelector('div').append(detail);
        }
      }
      item.append(button('+', `Добавить: ${food.name}`, () => add(food)));
      return item;
    }));
  }

  function renderDish() {
    const illustrated = plate.map((entry, plateIndex) => ({...entry, plateIndex, artwork: foodArtwork(entry.food)}))
      .filter(entry => entry.artwork);
    const side = $('dish-side');
    const beside = illustrated.filter(({food}) => servedBesidePlate(food));
    side.hidden = beside.length === 0;
    side.replaceChildren(...beside.map(({food, plateIndex, artwork}) => {
      const figure = button('', `Изменить вес: ${food.name}`, () => {
        $('ingredients').children[plateIndex].querySelector('.portion-amount').focus();
      });
      figure.className = 'side-food';
      if (isWarmShrimpSalad(food)) figure.classList.add('side-food--salad');
      if (isBeer(food)) figure.classList.add('side-food--beer');
      if (/^(?:айс де люкс|мак\s*флурри)(?:$|[ ,])/iu.test(food.name)) figure.classList.add('side-food--ice-cream');
      figure.title = food.name;
      figure.append(foodVisual(artwork));
      return figure;
    }));
    const foods = illustrated.filter(({food}) => !servedBesidePlate(food));
    const count = foods.length;
    $('dish-foods').replaceChildren(...foods.map(({food, grams, plateIndex, artwork}, index) => {
      const angle = count === 2 ? index * Math.PI : count <= 4 ? index * 2 * Math.PI / count - Math.PI / 2 : index * 2.399963;
      const radius = count === 1 ? 0 : count <= 4 ? 22 : 32 * Math.sqrt(index / (count - 1));
      const y = 50 + Math.sin(angle) * radius;
      const figure = button('', `Изменить вес: ${food.name}`, () => {
        $('ingredients').children[plateIndex].querySelector('.portion-amount').focus();
      });
      figure.className = 'dish-food';
      figure.title = food.name;
      figure.dataset.plateIndex = plateIndex;
      figure.style.setProperty('--x', `${50 + Math.cos(angle) * radius}%`);
      figure.style.setProperty('--y', `${y}%`);
      figure.style.setProperty('--layer', Math.round(y));
      figure.style.setProperty('--size', `${portionSize(grams, count, radius)}cqw`);
      figure.style.setProperty('--radius', radius);
      figure.style.setProperty('--tilt', `${(index % 5 - 2) * 8}deg`);
      figure.append(foodVisual(artwork));
      return figure;
    }));
  }

  function renderPlate() {
    $('result').replaceChildren();
    $('count').textContent = plate.length;
    $('empty').hidden = plate.length > 0;
    $('calculate').disabled = plate.length === 0;
    renderDish();
    $('ingredients').replaceChildren(...plate.map((entry, index) => {
      const {item, detail} = row(entry.food.name, '');
      const input = document.createElement('input');
      input.className = 'portion-amount';
      input.type = 'number';
      input.min = '0.01';
      input.max = '100000';
      input.step = 'any';
      input.required = true;
      input.value = entry.grams;
      const liquid = entry.food.unit === 'ml';
      const unit = liquid ? 'мл' : 'г';
      input.setAttribute('aria-label', `${liquid ? 'Объём в миллилитрах' : 'Вес в граммах'}: ${entry.food.name}`);
      const update = () => {
        const food = nutritionFood(entry);
        detail.textContent = input.validity.valid
          ? food.kcal === null ? `Калорийность не указана · ${liquid ? 'объём в мл' : 'вес в граммах'}`
            : `${round(input.valueAsNumber * food.kcal / 100)} ккал${entry.manualNutrition?.kcal !== undefined ? ' · введено вручную' : ''} · ${unit}`
          : liquid ? 'Введите объём в миллилитрах' : 'Введите вес в граммах';
      };
      input.addEventListener('input', () => {
        entry.grams = input.value;
        $('result').replaceChildren();
        update();
        const figure = $('dish-foods').querySelector(`[data-plate-index="${index}"]`);
        if (figure && input.validity.valid) {
          const radius = Number(figure.style.getPropertyValue('--radius'));
          figure.style.setProperty('--size', `${portionSize(entry.grams, $('dish-foods').childElementCount, radius)}cqw`);
        }
        save();
      });
      update();
      const missingKeys = keys.filter(key => entry.food[key] === null);
      if (missingKeys.length) {
        const editor = document.createElement('details');
        editor.className = 'nutrition-editor';
        const heading = document.createElement('summary');
        heading.textContent = `Ввести КБЖУ на 100 ${unit}`;
        const fields = document.createElement('div');
        fields.className = 'nutrition-fields';
        const labels = {kcal:'Ккал',p:'Белки, г',f:'Жиры, г',c:'Углеводы, г'};
        for (const key of missingKeys) {
          const label = document.createElement('label');
          label.textContent = labels[key];
          const field = document.createElement('input');
          field.type = 'number';
          field.min = '0';
          field.max = key === 'kcal' ? '1000' : '100';
          field.step = 'any';
          field.inputMode = 'decimal';
          field.value = entry.manualNutrition?.[key] ?? '';
          field.setAttribute('aria-label', `${labels[key]} на 100 ${unit}: ${entry.food.name}`);
          field.addEventListener('input', () => {
            if (!field.validity.valid) return;
            setManualNutrient(entry,key,field.value === '' ? null : field.valueAsNumber);
            $('result').replaceChildren();
            update();
            save();
          });
          label.append(field);
          fields.append(label);
        }
        editor.append(heading,fields);
        item.firstElementChild.append(editor);
      }
      item.append(input, button('×', `Убрать: ${entry.food.name}`, () => {
        plate.splice(index, 1);
        save();
        renderPlate();
      }));
      return item;
    }));
  }

  $('meal').addEventListener('submit', event => {
    event.preventDefault();
    const rows = plate.map(entry => ({food:nutritionFood(entry), grams:Number(entry.grams)}));
    const {weight, volume, kcal, p, f, c} = totals(rows);
    const energy = document.createElement('strong');
    const knownEnergy = rows.filter(({food}) => food.kcal !== null);
    energy.textContent = kcal !== null ? `${round(kcal)} ккал`
      : knownEnergy.length ? `${round(totals(knownEnergy).kcal)} ккал по известным позициям`
        : 'Для расчёта нужны данные';
    const macros = [p,f,c].map(value => value === null ? 'неполные данные' : `${round(value)} г`);
    const info = document.createElement('small');
    const quantities = [weight ? `${round(weight)} г всего` : '', volume ? `${round(volume)} мл напитков` : ''].filter(Boolean);
    info.textContent = [...quantities, `Белки: ${macros[0]}`, `Жиры: ${macros[1]}`, `Углеводы: ${macros[2]}`].join(' · ');
    $('result').replaceChildren(energy, info);
    if (rows.some(({food}) => food.estimated)) {
      const note = document.createElement('small');
      note.textContent = 'Итог включает приблизительные оценки по фото.';
      $('result').append(note);
    }
    const incomplete = rows.filter(({food}) => keys.some(key => food[key] === null));
    if (incomplete.length) {
      const note = document.createElement('small');
      const names = [...new Set(incomplete.map(({food}) => food.name))];
      note.textContent = `Не хватает данных для полного расчёта: ${names.join(', ')}. Введите значения в карточке блюда.`;
      $('result').append(note);
    }
  });

  $('custom').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = data.get('name').trim();
    if (!name) return;
    const nutrients = Object.fromEntries(keys.map(key => [key, data.get(key) === '' ? null : Number(data.get(key))]));
    add({name, ...nutrients, source:'С упаковки'});
    event.currentTarget.reset();
  });

  $('query').addEventListener('input', () => {
    revision += 1;
    visibleMatches = 100;
    reviewPage = 0;
    online = [];
    $('status').textContent = '';
    renderCatalog();
  });
  $('art-count').textContent = `С иллюстрацией: ${round(artworkCount)} из ${round(allFoods.length)}`;
  $('art-review').addEventListener('change', () => {
    reviewPage = 0;
    renderCatalog();
  });
  for (const [id, offset] of [['review-prev', -1], ['review-next', 1]]) {
    $(id).addEventListener('click', () => {
      reviewPage += offset;
      renderCatalog();
      $('catalog').scrollTop = 0;
    });
  }
  $('more').addEventListener('click', () => {
    visibleMatches += 100;
    renderCatalog();
  });
  for (const id of ['catalog-mode', 'venue', 'samara-nutrition', 'samara-drinks-only']) {
    $(id).addEventListener('change', () => {
      visibleMatches = 100;
      renderCatalog();
    });
  }

  $('search').addEventListener('submit', async event => {
    event.preventDefault();
    if ($('catalog-mode').value === 'samara') return;
    $('art-review').value = '';
    renderCatalog();
    const query = $('query').value.trim();
    if (query.length < 2) {
      $('status').textContent = 'Введите хотя бы две буквы.';
      return;
    }
    if (Date.now() - lastSearch < 6500) {
      $('status').textContent = 'Повторите поиск через несколько секунд.';
      return;
    }
    lastSearch = Date.now();
    const request = ++revision;
    $('online').disabled = true;
    $('status').textContent = 'Ищем в Open Food Facts…';
    const params = new URLSearchParams({
      search_terms: query, search_simple: '1', action: 'process', json: '1', page_size: '25',
      fields: 'code,product_name,product_name_ru,brands,nutrition_data_per,serving_size,product_quantity_unit,nutriments'
    });
    try {
      const response = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, {
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json();
      if (request !== revision) return;
      online = data.products.flatMap(product => {
        const name = (product.product_name_ru || product.product_name || '').trim();
        const nutrient = key => {
          const raw = product.nutriments?.[key];
          if (raw === undefined || raw === null || raw === '') return null;
          const value = Number(raw);
          return Number.isFinite(value) && value >= 0 ? value : null;
        };
        const kcal = nutrient('energy-kcal_100g');
        const liquid = /ml|cl|^l$|мл/i.test(product.product_quantity_unit || '')
          || /\d\s*(?:ml|cl|l|мл)(?:\b|$)/i.test(product.serving_size || '');
        if (!name || kcal === null || liquid || product.nutrition_data_per !== '100g') return [];
        return [{name: [name, product.brands].filter(Boolean).join(' · '), kcal,
          p:nutrient('proteins_100g'), f:nutrient('fat_100g'), c:nutrient('carbohydrates_100g'),
          source:'Open Food Facts'}];
      });
      $('status').textContent = online.length
        ? `Найдено в Open Food Facts: ${online.length}`
        : 'Нет подходящих записей. Можно ввести данные с упаковки.';
      renderCatalog();
    } catch {
      if (request === revision) $('status').textContent = 'Онлайн-каталог недоступен. Можно выбрать продукт из справочника или добавить свой.';
    } finally {
      $('online').disabled = false;
    }
  });

  const photoInput = $('meal-photo');
  const camera = $('meal-camera');
  $('take-meal-photo').addEventListener('click', () => camera.click());
  camera.addEventListener('change', () => {
    if (camera.files.length) {
      photoInput.files = camera.files;
      photoInput.dispatchEvent(new Event('change'));
    }
    camera.value = '';
  });
  const preview = $('meal-photo-preview');
  const review = $('photo-review');
  const photoStatus = $('photo-status');
  const scanButton = $('scan-photo');
  if (location.hostname.endsWith('.github.io')) {
    $('photo-scan').hidden = true;
    photoStatus.textContent = 'Для распознавания откройте локальную версию приложения на телефоне в той же сети Wi-Fi, что и компьютер.';
  }
  let photoUrl;
  photoInput.addEventListener('change', () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    const file = photoInput.files[0];
    photoUrl = file ? URL.createObjectURL(file) : '';
    preview.hidden = !file;
    if (file) preview.src = photoUrl;
    else preview.removeAttribute('src');
    review.hidden = true;
    photoStatus.textContent = '';
  });

  const scanFields = [
    ['name', 'Блюдо'], ['grams', 'Вес, г', 5000], ['kcal', 'Ккал', 1000],
    ['p', 'Белки, г', 100], ['f', 'Жиры, г', 100], ['c', 'Углеводы, г', 100]
  ];
  $('photo-scan').addEventListener('submit', async event => {
    event.preventDefault();
    const file = photoInput.files[0];
    review.hidden = true;
    if (location.protocol === 'file:') {
      photoStatus.textContent = 'Для анализа по фото откройте приложение через локальный сервер.';
      return;
    }
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        !file.size || file.size > 8388608) {
      photoStatus.textContent = 'Выберите JPEG, PNG или WebP размером до 8 МБ.';
      return;
    }
    scanButton.disabled = photoInput.disabled = true;
    photoStatus.textContent = 'Распознаём еду…';
    try {
      const response = await fetch('/api/photo-analysis', {method: 'POST', body: file});
      const data = await response.json();
      if (!response.ok) {
        photoStatus.textContent = data.error || 'Анализ недоступен.';
        return;
      }
      $('photo-entries').replaceChildren(...data.foods.map(food => {
        const group = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = food.name;
        const remove = button('Убрать из списка', 'Убрать ' + food.name, () => {
          group.remove();
          review.hidden = !$('photo-entries').childElementCount;
        });
        group.append(legend);
        for (const [key, title, max] of scanFields) {
          const label = document.createElement('label');
          const input = document.createElement('input');
          input.name = key;
          input.value = food[key];
          input.required = true;
          if (max) {
            input.type = 'number';
            input.min = key === 'grams' ? '1' : '0';
            input.max = max;
            input.step = 'any';
          } else input.maxLength = 120;
          label.append(title, input);
          group.append(label);
        }
        group.append(remove);
        return group;
      }));
      review.hidden = !data.foods.length;
      photoStatus.textContent = review.hidden ? 'Еда не распознана. Попробуйте другое фото.' : '';
    } catch {
      photoStatus.textContent = 'Сервер анализа недоступен.';
    } finally {
      scanButton.disabled = photoInput.disabled = false;
    }
  });
  review.addEventListener('submit', event => {
    event.preventDefault();
    const entries = Array.from($('photo-entries').children, group => ({
      grams: group.elements.grams.value,
      food: {
        name: group.elements.name.value.trim(), source: 'Оценка по фото', estimated: true,
        ...Object.fromEntries(keys.map(key => [key, Number(group.elements[key].value)]))
      }
    }));
    if (!entries.length || entries.some(({food}) => !food.name)) {
      photoStatus.textContent = 'Укажите названия блюд.';
      return;
    }
    plate.push(...entries);
    save();
    renderPlate();
    review.hidden = true;
    $('photo-entries').replaceChildren();
    photoStatus.textContent = 'Блюда добавлены в тарелку.';
    $('calculate').focus();
  });

  renderCatalog();
  renderPlate();
}
