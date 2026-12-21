// v8.4, pure: stylised map data and the zoom camera for the ground picker's "fly down to the city" animation.
// The outlines are hand-simplified (a dozen points a country), drawn for looks and not for accuracy. Points are [lon, lat].
// No DOM here, so the camera is unit-tested; the canvas player is src/menu/mapzoom.js.

export const CONTINENTS = {
  eurasia: [[-9, 37], [-9, 43], [-2, 43.5], [-4, 48], [2, 51], [8, 54], [10, 57], [5, 60], [5, 62], [14, 68], [25, 71], [40, 68], [60, 69], [80, 73], [105, 77], [130, 72], [160, 70], [180, 68], [180, 65], [170, 60], [163, 58], [156, 51], [142, 53], [140, 48], [132, 43], [128, 39], [126, 35], [122, 40], [118, 38], [121, 32], [122, 30], [119, 25], [110, 21], [106, 18], [109, 12], [105, 9], [101, 13], [100, 8], [103, 2], [98, 8], [97, 17], [92, 21], [88, 22], [80, 15], [78, 8], [73, 16], [72, 21], [67, 24], [58, 25], [57, 27], [50, 30], [48, 29], [51, 25], [56, 26], [59, 22], [52, 16], [43, 13], [39, 21], [35, 28], [34, 31], [36, 36], [30, 36], [27, 37], [26, 40], [29, 41], [24, 40], [23, 37], [19, 40], [13, 45], [18, 40], [16, 38], [12, 42], [8, 44], [3, 43], [0, 39], [-5, 36]],
  africa: [[-17, 21], [-17, 15], [-12, 8], [-8, 4.5], [5, 5], [9, 4], [10, -2], [13, -12], [12, -18], [15, -27], [18, -33], [20, -35], [27, -34], [32, -28], [35, -24], [35, -18], [40, -15], [40, -10], [39, -5], [43, 0], [51, 11], [43, 12], [38, 18], [33, 28], [32, 31], [25, 32], [20, 31], [11, 33], [10, 37], [0, 36], [-6, 35], [-10, 30]],
  northAmerica: [[-168, 66], [-162, 70], [-140, 70], [-125, 70], [-95, 72], [-82, 68], [-65, 60], [-55, 52], [-66, 45], [-70, 42], [-76, 36], [-81, 31], [-80, 25], [-83, 29], [-90, 30], [-97, 27], [-97, 21], [-90, 21], [-88, 16], [-83, 15], [-83, 9], [-78, 8], [-80, 7.5], [-86, 11], [-92, 15], [-105, 20], [-110, 24], [-115, 30], [-118, 34], [-124, 40], [-124, 48], [-135, 58], [-150, 60], [-165, 60]],
  southAmerica: [[-78, 8], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-35, -6], [-39, -15], [-41, -22], [-48, -26], [-58, -35], [-63, -40], [-68, -50], [-70, -55], [-75, -50], [-73, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 0], [-77, 4]],
  australia: [[114, -22], [122, -18], [130, -12], [137, -12], [136, -15], [142, -11], [146, -19], [153, -26], [153, -31], [150, -37], [141, -38], [135, -34], [130, -32], [122, -34], [115, -34], [113, -26]],
};

// One or more rings per country; a country with no ring here (the small islands) is drawn as a blob around its grounds.
export const COUNTRIES = {
  India: [[[68.5, 23.5], [70, 21], [72.8, 19], [73.8, 15.5], [75, 12], [77, 8.2], [78.5, 9], [79.9, 10.3], [80.4, 13.1], [80.2, 15.8], [85, 19.8], [87, 21.5], [89, 22], [92, 22], [93.5, 24], [95, 27.5], [97, 28.2], [92, 27], [89, 27], [88, 26.5], [84, 27.3], [80, 28.8], [79, 31], [78, 34], [77, 35.5], [74.5, 34.5], [74, 32.5], [75, 31], [74, 30], [72, 28], [70, 27.5], [69.5, 25]]],
  Pakistan: [[[61, 25], [66, 25.4], [68, 23.8], [71, 24.5], [70.5, 27.5], [72.5, 29], [74.5, 31], [74.5, 33], [74, 36.8], [72, 36.5], [71, 34.5], [70, 33], [66.5, 31], [66, 29.5], [62, 29.5]]],
  'Sri Lanka': [[[79.8, 9.6], [80.6, 9.8], [81.8, 7.5], [81.4, 6.2], [80.3, 5.9], [79.9, 7.5]]],
  Bangladesh: [[[88.1, 24], [88.5, 26.4], [89.8, 26], [92, 25.2], [92.6, 22.8], [92.3, 21], [91.5, 22.3], [90.3, 22], [89.1, 21.8], [88.9, 23]]],
  UAE: [[[51.6, 24.1], [53.5, 24.2], [55.5, 23], [56.4, 24.9], [56.1, 26.1], [54.5, 24.6], [52, 24.9]]],
  England: [[[-5.7, 50.1], [1.4, 51.2], [1.7, 52.7], [0.2, 53.5], [-1.6, 55], [-2, 56], [-2.5, 56.5], [-1.8, 57.6], [-3, 58.6], [-5, 58.6], [-6, 56.5], [-5, 55], [-3.2, 54.8], [-3, 53.4], [-4.6, 53.3], [-4.2, 52.3], [-5.2, 51.8], [-3.2, 51.4], [-4.5, 51.1]]],
  Ireland: [[[-10, 51.8], [-6, 52.2], [-6, 53.5], [-5.5, 54.5], [-6.2, 55.2], [-8, 55.2], [-10, 54], [-10, 53]]],
  'Northern Ireland': [[[-8.2, 54.45], [-7.3, 54.1], [-6.3, 54.05], [-5.5, 54.35], [-5.6, 54.75], [-6.1, 55.2], [-6.95, 55.2], [-7.45, 54.85], [-8.0, 54.7]]],
  'South Africa': [[[16.5, -28.6], [18, -31.5], [18.4, -34.2], [20, -34.8], [25.5, -34], [28.5, -32.5], [31, -29.8], [32.8, -26.9], [32, -25.5], [31.3, -22.4], [29.5, -22.2], [26.5, -24.5], [24, -25.6], [20.5, -25.5], [20, -28.5]]],
  Zimbabwe: [[[25.3, -17.8], [29, -15.7], [31, -16], [33, -17.3], [32.8, -19.7], [32, -22.3], [29.5, -22.2], [27.5, -21.1], [26, -18.5]]],
  Australia: [CONTINENTS_AUS(), [[144.7, -40.7], [148.3, -40.9], [147.9, -43.2], [146, -43.5]]],
  'New Zealand': [[[172.7, -34.4], [174.5, -36.2], [175.5, -37], [178.5, -37.7], [177.5, -39.3], [176.8, -40.5], [175, -41.5], [174.7, -41.2], [175.2, -39.8], [173.9, -39.2], [174.6, -37.5]],
    [[172.7, -40.5], [174.3, -41.7], [173, -43.3], [171, -44.5], [169, -46.6], [166.5, -46], [168, -44], [170.5, -43], [171.5, -41.8]]],
};
function CONTINENTS_AUS() { return CONTINENTS.australia; }

const ZOOM_CITY_DEG = 5;       // width of the final city view, in degrees of longitude
const WORLD_DEG = 150;         // width of the opening view
export const MAP_SECONDS = 3.4;
// phases as fractions of the whole animation
const T = { hold0: 0.1, toCountry: 0.45, hold1: 0.56, toCity: 0.92 };

const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a, b, x) => a + (b - a) * x;

/** Bounding box [minLon, minLat, maxLon, maxLat] of a country's rings, or null when it has no outline here. */
export function countryBox(country) {
  const rings = COUNTRIES[country];
  if (!rings) return null;
  let a = 999, b = 999, c = -999, d = -999;
  for (const r of rings) for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a, b, c, d];
}

/** Where the view sits for one venue: { world, country, city } each { lon, lat, deg } (deg = degrees of longitude across the screen). */
export function mapStops(venue, aspect = 16 / 9) {
  const [lat, lon] = venue.geo;
  const box = countryBox(venue.country);
  let country;
  if (box) {
    const w = (box[2] - box[0]) * 1.5, h = (box[3] - box[1]) * 1.5 * aspect; // the width that makes the height fit too
    country = { lon: (box[0] + box[2]) / 2, lat: (box[1] + box[3]) / 2, deg: Math.max(10, w, h) };
  } else country = { lon, lat, deg: 12 }; // a small island: a regional view around it
  return { world: { lon: lerp(lon, 20, 0.4), lat: lerp(lat, 15, 0.4), deg: WORLD_DEG }, country, city: { lon, lat, deg: ZOOM_CITY_DEG } };
}

/** The camera at progress t in 0..1: { lon, lat, deg, stage: 'world' | 'country' | 'city', pin: 0..1, label: 0..1 }. */
export function mapView(venue, t, aspect = 16 / 9) {
  const s = mapStops(venue, aspect);
  const mix = (a, b, x) => ({ lon: lerp(a.lon, b.lon, x), lat: lerp(a.lat, b.lat, x), deg: Math.exp(lerp(Math.log(a.deg), Math.log(b.deg), x)) });
  let cam, stage;
  if (t < T.hold0) { cam = s.world; stage = 'world'; }
  else if (t < T.toCountry) { cam = mix(s.world, s.country, ease((t - T.hold0) / (T.toCountry - T.hold0))); stage = 'world'; }
  else if (t < T.hold1) { cam = s.country; stage = 'country'; }
  else if (t < T.toCity) { cam = mix(s.country, s.city, ease((t - T.hold1) / (T.toCity - T.hold1))); stage = 'country'; }
  else { cam = s.city; stage = 'city'; }
  return { ...cam, stage, pin: ease((t - 0.8) / 0.15), label: ease((t - T.toCity + 0.04) / 0.06) };
}

/** Lon/lat to screen pixels for a camera: equirectangular, a plain flat map. */
export function project(cam, w, h, lon, lat) {
  const k = w / cam.deg;
  return [w / 2 + (lon - cam.lon) * k, h / 2 - (lat - cam.lat) * k];
}
