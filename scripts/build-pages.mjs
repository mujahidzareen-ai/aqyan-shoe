import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const source = new URL('storefront/', root);
const output = new URL('pages-dist/', root);
const base = (process.env.PAGES_BASE_PATH ?? '/aqyan-shoe').replace(/\/$/, '');
if (!/^(\/(?:[\w.-]+\/)*[\w.-]+)?$/.test(base)) throw new Error('Invalid GitHub Pages base path.');
const read = (file) => readFile(new URL(file, source), 'utf8');
const write = (file, content) => writeFile(new URL(file, output), content);

function change(content, before, after) {
  if (!content.includes(before)) throw new Error('Missing preview template content: ' + before);
  return content.replace(before, after);
}

function previewPaths(html) {
  return html.replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_, attribute, path) => {
    const suffix = path === 'about' ? 'about/' : path;
    return attribute + '="' + base + '/' + suffix + '"';
  });
}

let home = await read('index.html');
home = change(home, 'Preview colours and sizes and prepare a booking.', 'Explore the interactive footwear design preview.');
home = change(home, '<script type="module" src="/pages.js"></script>', '');
home = change(home, 'Kotli, Azad Kashmir <span></span> Footwear for the whole family', 'AQYAN Shoe <span></span> Static design preview');
home = change(home, '<a href="/contact">Contact</a>', '');
home = change(home, '<a href="/contact">Contact</a><a href="/checkout">Checkout</a>', '');
home = change(home, '<h2>The store</h2>', '<h2>The project</h2>');
home = change(home, '<a class="button lime" href="/contact">Contact the store</a>', '<a class="button lime" href="/about">About the project</a>');
home = change(home, 'Find us<br>in Kotli.', 'Inspired by<br>Kotli.');
home = change(home, 'Pick a pair and choose your size and colour before preparing a booking for pickup.',
  'Explore an illustrative collection of shoes for men, women and kids.');
home = change(home, 'Catalogue preview</span>', 'Design demo · No orders or payments</span>');
home = home.replaceAll('Booking bag', 'Saved styles').replaceAll('booking bag', 'saved styles').replaceAll('Shopping bag', 'Saved styles');

let about = await read('pages/about.html');
about = about.replace(/(<h2 id="about-story">[^<]*<\/h2>)[\s\S]*?(<div class="page-actions">)/,
  '$1<p>This design preview explores a footwear collection for men, women and kids. Browse the styles and try the colour and size previews.</p>$2');
about = change(about, '<a class="button light-button" href="/contact">Contact AQYAN</a>', '');
const aboutPage = home.replace(/<main>[\s\S]*?<\/main>/, '<main id="main-content">\n' + about + '\n</main>')
  .replace(/<title>[^<]*<\/title>/, '<title>About AQYAN Shoe | Design preview</title>')
  .replace('href="#collection">Skip to collection', 'href="#main-content">Skip to content');

let shop = await read('shop.js');
shop = change(shop,
  "import { addPair, getBag, maxQuantity, money, productLine, subtotal, updateQuantity }",
  "import { addPair, getBag, maxQuantity, money, productLine, updateQuantity }");
shop = shop.replace("'<p>Your bag is empty.</p>", "'<p>No saved styles yet.</p>");
shop = change(shop, "  content.innerHTML = bagMarkup() + '<div class=\"bag-total\"><span>Subtotal</span><span>' + money(subtotal())\n    + '</span></div><a class=\"button dark\" href=\"/checkout\">Go to checkout</a>';",
  "  content.innerHTML = bagMarkup() + '<p class=\"form-note\">Selections stay in this browser. This design preview does not accept orders.</p>';");
shop = shop.replaceAll(' Add to bag', ' Save style').replaceAll('Shopping bag, ', 'Saved styles, ').replaceAll('Keep shopping', 'Keep browsing')
  .replaceAll('This selection exceeds the bag limit.', 'The saved styles list is full.');
shop = shop.replaceAll("'/?", "'" + base + '/?').replaceAll("'/#", "'" + base + '/#')
  .replaceAll('href="/#', 'href="' + base + '/#');
shop = change(shop, "if (location.pathname !== '/' && item.pathname === location.pathname)", "if (location.pathname !== " + JSON.stringify(base + '/') + " && item.pathname === location.pathname)");
const ui = change(await read('ui.js'), "'/assets/' + file", JSON.stringify(base + '/assets/') + ' + file');
const cart = change(await read('cart.js'), "'aqyan-booking-bag-v1'", "'aqyan-design-preview-bag-v1'");

for (const [page, html] of [['home', home], ['about', aboutPage]]) {
  if (/<form\b[^>]*\b(?:contact|order|checkout)|href="\/(?:checkout|contact)\b|src="\/pages\.js"/i.test(html)) {
    throw new Error('A transactional control remained in the ' + page + ' preview.');
  }
}

await rm(output, { recursive: true, force: true });
await mkdir(new URL('about/', output), { recursive: true });
await cp(new URL('assets/', source), new URL('assets/', output), { recursive: true });
await Promise.all([
  write('index.html', previewPaths(home)),
  write('about/index.html', previewPaths(aboutPage)),
  write('shop.js', shop),
  write('ui.js', ui),
  write('cart.js', cart),
  write('config.js', "export const store = { whatsapp: '', instagram: '', facebook: '', tiktok: '', previewCatalogue: true };\n"),
  ...['catalogue.js', 'styles.css'].map(async (file) => write(file, await read(file))),
  write('.nojekyll', '')
]);
console.log('Built the static storefront design preview at ' + (base || '/') + '.');
