// The page a shared trail link opens (made by HikeShare.cs in the game): ?trail=12345&v=1&distance=2300&look=-60&down=5
// Only trail is needed; the rest say where on it to start and which way to look.

// Once the game is in the App Store, put its address here: the page then shows "Get the app".
const appStore = '';

// Trail names, the same as in the game (HikeTrailNames.cs and HikeTrails.LengthOf). When a word is added there, add it here.
const skies = ['Misty Veiled', 'Foggy Fogbound', 'Hazy Balmy', 'Breezy Airy Fresh', 'Windy Windswept', 'Gusty Blustery', 'Sunny Sunlit',
  'Bright Fair', 'Still Hushed Windless', 'Calm Quiet Serene Tranquil', 'Rainy Wet', 'Drizzly Damp'].map(words => words.split(' '));
const lands = ['Ridge Crest Ridgeline', 'Upland Uplands Highlands', 'Knoll Hillock', 'Rise Ascent', 'Bluff Bluffs Ledges', 'Dome Knob Bald',
  'Hollow Bowl', 'Glen Vale Valley', 'Dell Dale', 'Gully Ravine', 'Meadow Lea Grassland', 'Heath Heathland', 'Moor Moorland',
  'Glade Clearing', 'Lawn Lawns', 'Pasture Fields Paddock', 'Grove Woods Woodland', 'Thicket Brushwood', 'Holt Beechwood',
  'Timber Forest Pinewood'].map(words => words.split(' '));
const endings = ['Walk Stroll Ramble', 'Path Footpath Way', 'Trail Trek Route'].map(words => words.split(' '));

function mix(x) {
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}
const pick = (number, salt, count) => mix(number ^ salt) % count;
const lengthOf = number => number === 1 ? 0 : pick(number, 0x6c8e9cf5, 3);

function trailName(number) {
  const skyWords = skies[pick(number, 0x3c6ef372, 12)];
  const landWords = lands[pick(number, 0xa54ff53a, 20)];
  const endWords = endings[lengthOf(number)];
  let sky = skyWords[pick(number, 0x85ebca6b, skyWords.length)];
  let land = landWords[pick(number, 0xc2b2ae35, landWords.length)];
  let end = endWords[pick(number, 0x165667b1, endWords.length)];
  const tooLong = () => sky.length + land.length + end.length + 2 > 22;
  if (tooLong()) end = endWords[0];
  if (tooLong()) land = landWords[0];
  if (tooLong()) sky = skyWords[0];
  return `${sky} ${land} ${end}`;
}

// The link's numbers, read as strictly as the game does; null when there's no such trail.
function readLink(search) {
  const query = new URLSearchParams(search);
  const whole = (key, pattern = /^\d{1,9}$/) => pattern.test(query.get(key) ?? '') ? Number(query.get(key)) : null;
  const number = whole('trail');
  if (!number || number > 99999) return null;
  const kilometres = [1, 5, 10][lengthOf(number)];
  const metres = Math.min(whole('distance', /^\d{1,9}(\.\d+)?$/) ?? 0, kilometres * 1000);
  const play = new URLSearchParams({ trail: number });
  if (whole('v')) play.set('v', whole('v'));
  if (metres >= 1) {
    play.set('distance', metres);
    for (const key of ['look', 'down']) {
      const degrees = whole(key, /^-?\d{1,3}$/);
      if (degrees !== null) play.set(key, degrees);
    }
  }
  return { number, name: trailName(number), kilometres, metres, play: '../play/?' + play };
}

if (typeof document !== 'undefined') {
  const show = (id, text) => {
    const element = document.getElementById(id);
    if (text !== undefined) element.textContent = text;
    element.hidden = false;
  };
  const link = readLink(location.search);
  if (link) {
    const number = String(link.number).padStart(5, '0');
    document.title = `${link.name} — Zen of the Woods`;
    show('name', link.name);
    show('details', `${link.kilometres} km · Trail #${number}`);
    // Rounded down to a tenth, as in the game.
    const along = (Math.floor(link.metres / 100) / 10).toFixed(1);
    show('about', link.metres >= 1
      ? `Someone shared a spot ${along} km along this trail. You’ll start there${link.play.includes('&look=') ? ', looking the way they were' : ''}.`
      : 'Someone shared this trail with you. You’ll start at the trailhead.');
    document.getElementById('play').href = link.play;
    show('actions');
    show('play-note');
    if (appStore) {
      document.getElementById('app').href = appStore;
      show('app');
      show('app-note', `In the app, choose New trail, then Enter a trail number, and type ${link.number}.`);
    }
  } else {
    show('name', 'Trail not found');
    show('about', 'This link has no trail number from 1 to 99,999. Ask for it again, or pick a trail of your own.');
  }
}
