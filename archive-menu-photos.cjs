const {mkdir, writeFile, stat} = require('node:fs/promises');
const {createHash} = require('node:crypto');
const {join} = require('node:path');
require('./samara-catalog');
require('./samara-drinks');
require('./cup-cup-menu');

const formats = {'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/avif':'avif'};
const collectionDate = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Samara', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
const folder = join(__dirname, 'menu-photo-files');
const urls = [...new Set(globalThis.samaraDishes.map(dish => dish.photo).filter(Boolean))];

async function archive(url) {
  const identifier = createHash('sha256').update(url).digest('hex').slice(0, 32);
  for (const extension of Object.values(formats)) {
    const name = `${identifier}.${extension}`;
    if (await stat(join(folder,name)).then(file => file.size > 0, () => false)) return 'menu-photo-files/' + name;
  }
  const response = await fetch(url, {signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error(`HTTP ${response.status}, ${response.headers.get('content-type')}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 12_000_000) throw Error('Unexpected image size');
  const extension = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'jpg'
    : bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'png'
    : bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP' ? 'webp'
    : bytes.toString('ascii',4,8) === 'ftyp' && ['avif','avis'].includes(bytes.toString('ascii',8,12)) ? 'avif'
    : null;
  if (!extension) throw Error(`Unsupported image data: ${response.headers.get('content-type')}`);
  const filename = `${identifier}.${extension}`;
  await writeFile(join(folder,filename),bytes,{flag:'wx'});
  return 'menu-photo-files/' + filename;
}

async function main() {
  await mkdir(folder,{recursive:true});
  const photos = new Map();
  let next = 0;
  const errors = [];
  await Promise.all(Array.from({length:8},async () => {
    while (next < urls.length) {
      const url = urls[next++];
      try { photos.set(url,await archive(url)); }
      catch(error){ errors.push([url,error.message]); }
      const done = photos.size + errors.length;
      if (done % 400 === 0) console.log(`${done}/${urls.length} · saved ${photos.size}`);
    }
  }));
  const manifest = {collectionDate, files:[...photos].sort(), errors};
  await writeFile(join(__dirname,'samara-photo-files.js'),
    'globalThis.samaraPhotoFiles = ' + JSON.stringify(manifest) + ';\n');
  const positions = [...globalThis.samaraDishes, ...globalThis.samaraDrinks, ...globalThis.cupCupMenu.dishes];
  await writeFile(join(__dirname,'samara-menu-snapshot.js'),
    'globalThis.samaraMenuSnapshot = ' + JSON.stringify({collectionDate,positions}) + ';\n');
  console.log(JSON.stringify({saved:photos.size,failed:errors.length}));
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode=1; });
else module.exports = {archive};
