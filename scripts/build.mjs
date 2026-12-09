import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { products } from '../storefront/catalogue.js';
import { store } from '../storefront/config.js';

const root = new URL('../', import.meta.url);
const source = new URL('storefront/', root);
const dist = new URL('dist/', root);
const types = {
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml',
  webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8'
};
const home = await readFile(new URL('index.html', source), 'utf8');
const entries = { '/': ['text/html; charset=utf-8', home] };
const titles = { about: 'About AQYAN Shoe', contact: 'Contact AQYAN Shoe', checkout: 'Checkout', 'store-admin': 'Store inbox' };
for (const [route, title] of Object.entries(titles)) {
  const fragment = await readFile(new URL('pages/' + route + '.html', source), 'utf8');
  const page = home.replace(/<main>[\s\S]*?<\/main>/, '<main id="main-content">\n' + fragment + '\n</main>')
    .replace(/<title>[^<]*<\/title>/, '<title>' + title + ' | AQYAN Shoe</title>')
    .replace('href="#collection">Skip to collection', 'href="#main-content">Skip to content');
  entries['/' + route] = ['text/html; charset=utf-8', page];
}

async function include(directory, prefix = '') {
  const children = await readdir(directory, { withFileTypes: true });
  for (const child of children) {
    const path = prefix + '/' + child.name;
    if (child.isDirectory()) {
      if (child.name !== 'pages') await include(new URL(child.name + '/', directory), path);
      continue;
    }
    const extension = child.name.split('.').at(-1);
    if (!types[extension]) continue;
    const bytes = await readFile(new URL(child.name, directory));
    entries[path] = [types[extension], bytes.toString(['webp', 'woff2'].includes(extension) ? 'base64' : 'utf8')];
  }
}

await include(source);
const code = await readFile(new URL('worker/index.js', root), 'utf8');
await mkdir(new URL('server/', dist), { recursive: true });
await mkdir(new URL('.openai/', dist), { recursive: true });
await writeFile(new URL('.openai/hosting.json', dist), await readFile(new URL('.openai/hosting.json', root)));
await writeFile(new URL('server/index.js', dist),
  'const catalogue = ' + JSON.stringify(products) + ';\nconst configuration = ' + JSON.stringify(store)
  + ';\nconst assets = ' + JSON.stringify(entries) + ';\n' + code);
console.log('Built AQYAN Shoe with ' + products.length + ' products and ' + Object.keys(entries).length + ' routes and assets.');
