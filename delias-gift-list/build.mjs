import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = name => readFile(name, 'utf8');
const [worker, page, catalog] = await Promise.all(['registry.mjs','index.html','gifts.json'].map(read));
const gifts = JSON.parse(catalog);
const ids = new Set();
for (const gift of gifts) {
  if (!/^[a-z0-9-]+$/.test(gift.id) || ids.has(gift.id) || !gift.name?.trim()) throw Error('Check gift name and unique ID');
  for (const url of [gift.shop, gift.picture]) {
    if (url && new URL(url).protocol !== 'https:') throw Error('Gift links must use HTTPS');
  }
  ids.add(gift.id);
}
await mkdir('dist/server', {recursive:true});
await writeFile('dist/server/index.js', worker + '\nexport default registry(' + JSON.stringify({page,gifts}) + ');\n');
