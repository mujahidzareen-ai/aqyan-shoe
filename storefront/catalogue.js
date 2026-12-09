const palette = {
  Black: '#24252a', White: '#f0eee7', 'Slate Grey': '#777e87',
  Cognac: '#97603b', Espresso: '#50382b', Navy: '#344b73', Cobalt: '#3f62bd',
  'Volt Lime': '#bddb32', 'Forest Green': '#465b42', Sand: '#c6a480',
  'Dusty Rose': '#ca8a9a', 'Leaf Green': '#76956f', 'Soft Sage': '#8ca58c',
  Rosewood: '#9e5f65', Mulberry: '#6b4761', 'Sky Pop': '#75a9d5',
  'Lilac Pop': '#a185c6', 'Peach Cream': '#e5a385', 'Sea Glass': '#83ac9b',
  Lilac: '#ab91c6', Ocean: '#5091b2', Berry: '#b75074', Stone: '#adaba0'
};

const collections = {
  men: {
    sizes: [39, 40, 41, 42, 43, 44, 45],
    shades: ['Black', 'Slate Grey', 'Cognac', 'Navy', 'Espresso'],
    athletic: ['Black', 'White', 'Slate Grey', 'Navy', 'Cognac'],
    entries: [
      ['stride', 'Stride Runner', 'Running sneaker', 5490, 'A sculpted sole, a lace-up mesh upper, and colour accents made to stand out.', ['Volt Lime', 'Cobalt', 'Black', 'White', 'Slate Grey']],
      ['loafer', 'Everyday Penny', 'Penny loafer', 5990, 'A classic slip-on with a saddle strap and a neatly stitched toe.', ['Cognac', 'Espresso', 'Black', 'Slate Grey', 'Navy']],
      ['avenue', 'Avenue Court', 'Court sneaker', 4990, 'A retro court profile with overlays and a clean contrast sole.', 'athletic'],
      ['tempo', 'Tempo Knit', 'Knit jogger', 5190, 'A simple knit trainer with tonal stitching and a rounded heel.', 'athletic'],
      ['form', 'Form Derby', 'Derby dress shoe', 6290, 'An open-laced derby with a rounded profile for formal outfits.'],
      ['trail', 'Ridge Trail', 'Trail sneaker', 5790, 'An outdoor-inspired sneaker with a textured, lugged sole.', ['Forest Green', 'Black', 'Slate Grey', 'Navy', 'Cognac']],
      ['harbour', 'Harbour Strap', 'Two-strap sandal', 3990, 'Two broad straps and a low-profile sole for warm days.'],
      ['metro', 'Metro Slip-On', 'Canvas slip-on', 4490, 'A low-profile slip-on with a clean canvas upper.'],
      ['field', 'Field Chukka', 'Chukka boot', 6490, 'An ankle-height lace-up with a simple two-eyelet profile.']
    ]
  },
  women: {
    sizes: [36, 37, 38, 39, 40, 41],
    shades: ['Dusty Rose', 'Leaf Green', 'Black', 'Navy', 'White'],
    entries: [
      ['court', 'Court Muse', 'Low-top sneaker', 4790, 'A low-top sneaker with a rounded toe and contrast overlays.', ['Dusty Rose', 'Soft Sage', 'Black', 'Navy', 'White']],
      ['ballet', 'Studio Flat', 'Ballet flat', 3890, 'A rounded ballet flat with a slim strap and a pared-back silhouette.', ['Rosewood', 'Mulberry', 'Black', 'Leaf Green', 'White']],
      ['drift', 'Drift Trainer', 'Running sneaker', 4990, 'An airy running-style trainer with sculpted panels and a lace-up upper.'],
      ['dune', 'Dune Sandal', 'Block-heel sandal', 4590, 'A clean ankle-strap sandal with a low block heel.'],
      ['luna', 'Luna Penny', 'Penny loafer', 5290, 'A streamlined penny loafer with a low heel and classic strap.'],
      ['halo', 'Halo High', 'High-top sneaker', 5490, 'A chunky high-top with rounded panelling and contrast trim.'],
      ['petal', 'Petal Mary Jane', 'Mary Jane flat', 4090, 'A low flat with a rounded toe and a single strap.'],
      ['willow', 'Willow Boot', 'Ankle boot', 6190, 'A sleek ankle boot with a gently tapered toe and a low heel.'],
      ['cove', 'Cove Slide', 'Everyday slide', 3490, 'A simple slide with a wide strap and an open toe.']
    ]
  },
  kids: {
    sizes: [27, 28, 29, 30, 31, 32, 33, 34],
    shades: ['Sky Pop', 'Lilac', 'Black', 'Peach Cream', 'Leaf Green'],
    entries: [
      ['mini', 'Mini Dash', 'Strap sneaker', 3290, 'A chunky sneaker with one simple top strap and a rounded toe.', ['Sky Pop', 'Lilac Pop', 'Black', 'Peach Cream', 'Leaf Green']],
      ['play', 'Play Club', 'Two-strap sneaker', 3490, 'A low-cut sneaker with two straps and contrast panelling.', ['Peach Cream', 'Sea Glass', 'Black', 'Sky Pop', 'Lilac']],
      ['jump', 'Jump Start', 'Lace-up sneaker', 3590, 'A playground lace-up with a sporty silhouette and bright colour options.'],
      ['scout', 'Little Scout', 'Trail sneaker', 3790, 'A trek-inspired sneaker with a textured sole and rounded toe.'],
      ['school', 'School Step', 'School shoe', 3390, 'A simple school shoe with an easy single strap.', ['Black', 'Navy', 'Cognac', 'Slate Grey', 'Berry']],
      ['skip', 'Easy Skip', 'Canvas slip-on', 2990, 'A simple canvas slip-on for everyday outfits.'],
      ['splash', 'Splash Sandal', 'Outdoor sandal', 2890, 'An open sandal with an adjustable-looking strap silhouette.'],
      ['high', 'Playground High', 'High-top sneaker', 3890, 'A playful ankle-height sneaker with a round toe and a contrast sole.'],
      ['puddle', 'Puddle Boot', 'Rain boot', 3690, 'A short rain-boot silhouette with a deep tread and bright colours.']
    ]
  }
};

const oldAvailability = {
  stride: [[45], [39, 44]], court: [[41], [36]], mini: [[27], [33, 34]],
  loafer: [[39], [45]], ballet: [[36], [40, 41]], play: [[34], [27, 28]]
};

export const collectionNames = { men: 'Men', women: 'Women', kids: 'Kids' };
export const products = Object.entries(collections).flatMap(([collection, details]) =>
  details.entries.map(([id, name, type, price, description, shades], index) => {
    const colours = shades === 'athletic' ? details.athletic : shades ?? details.shades;
    return {
      id, name, type, price, description, collection, sizes: details.sizes, image: 'catalogue/' + id + '.webp',
      variants: colours.map((name, colour) => ({
        name, hex: palette[name],
        unavailable: index < 2 && colour < 2 ? oldAvailability[id]?.[colour] ?? [] : seededAvailability(details.sizes, index, colour)
      }))
    };
  })
);

function seededAvailability(sizes, index, colour) {
  if (colour === 0) return [];
  return [(index + colour) % 2 ? sizes.at(-1) : sizes[0]];
}

export const heroSlides = [
  { id: 'stride', image: 'hero.webp', accent: '#d0fa37', glow: '#36461f' },
  { id: 'loafer', image: 'hero-loafer.webp', accent: '#ffd287', glow: '#4a3820' },
  { id: 'court', image: 'hero-court.webp', accent: '#f8adbf', glow: '#4b2a36' },
  { id: 'mini', image: 'hero-kids.webp', accent: '#a3dff7', glow: '#213d4d' },
  { id: 'trail', image: 'hero-trail.webp', accent: '#c0e583', glow: '#30472b' }
];

export const productById = new Map(products.map((product) => [product.id, product]));
export function isAvailable(product, variant, size) {
  return Boolean(product && variant && product.sizes.includes(size) && !variant.unavailable.includes(size));
}
