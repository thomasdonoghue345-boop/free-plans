// Discover: things to do with the crew. Missions (hand-picked), epic UK drives, and real places near you
// from OpenStreetMap (free, no key). Loaded only when someone opens the Discover tab.

// [emoji, title, what you do, cost 0-3, how long, tags]
export const MISSIONS = [
  ['🌅', 'Sunrise summit', 'Walk up a hill in the dark, watch the sun come up, bacon butties after.', 1, 'Morning', 'out active'],
  ['🏎️', 'Go-kart grand prix', 'Proper race with a podium. Last place buys the first round.', 3, '2 hours', 'compete'],
  ['🔥', 'Fire pit night', 'Logs, marshmallows, a speaker and the stories you’ve told 100 times.', 1, 'Evening', 'out chill night'],
  ['👨‍🍳', 'Cook-off', 'Everyone makes one dish. Blind taste test, winner gets bragging rights for a year.', 2, 'Evening', 'food compete'],
  ['🎯', 'Darts & pool tournament', 'Draw the bracket on a napkin. Charity-shop trophy for the winner.', 1, 'Evening', 'compete night'],
  ['🏕️', 'One night camping', 'Tents, a lake, a stove, no signal. Back by lunch.', 2, 'Overnight', 'trip out'],
  ['🛍️', '£10 charity shop fit', 'Build an outfit for someone else with a tenner. They wear it to the pub.', 1, '2 hours', 'cheap compete'],
  ['🌌', 'Stargazing drive', 'Wait for a clear night, drive away from the lights, lie on the bonnet.', 1, 'Night', 'trip night out'],
  ['🍔', 'Burger crawl', 'Three burger spots in one night. Score each out of 10. Crown a king.', 2, 'Evening', 'food night'],
  ['💦', 'Waterfall hunt', 'Pick a waterfall about an hour away and make a day of it.', 1, 'Day', 'out trip'],
  ['🎳', 'Bowling + arcade', 'Classic for a reason. Loser picks the next mission.', 2, '2 hours', 'compete'],
  ['🔐', 'Escape room', '60 minutes to find out who actually has the brains.', 2, '2 hours', 'compete'],
  ['🚣', 'Kayak or paddleboard race', 'Hire a few, race to the other side and back.', 2, 'Half day', 'out active'],
  ['🧗', 'Climbing wall', 'Bouldering session, then a massive feed.', 2, '2 hours', 'active'],
  ['🎲', 'Spin-the-map day trip', 'Eyes shut, point at a map within 2 hours. Go there. Find its best pub.', 2, 'Day', 'trip'],
  ['⚽', 'Five-a-side', 'Book a pitch. Losing team buys the drinks.', 1, '2 hours', 'active compete'],
  ['🏊', 'Wild swim', 'Pick a known, safe swim spot, go in together, hot drinks straight after.', 1, 'Half day', 'out active'],
  ['🍳', 'Breakfast club', 'Monthly fry-up. Take turns picking the café.', 1, 'Morning', 'food cheap'],
  ['🎮', 'Tournament night', 'FIFA or Mario Kart bracket, pizza, a trophy and zero mercy.', 1, 'Evening', 'compete cheap night'],
  ['🎣', 'Fishing day', 'Rods, flasks, bacon rolls. Nobody catches anything. Perfect.', 2, 'Day', 'out chill'],
  ['🚴', 'Bike to a pub', 'Ride somewhere 10 miles away. Pint. Ride back (slower).', 1, 'Half day', 'active out'],
  ['🎬', 'Cinema double bill', 'Two films back to back. £5 snack budget each.', 2, 'Evening', 'chill'],
  ['🕵️', 'Mystery mission', 'One person plans the whole day in secret. Everyone else just turns up.', 2, 'Day', 'trip'],
  ['🍕', 'Pizza from scratch', 'Make the dough, go wild on toppings, judge the best one.', 1, 'Evening', 'food cheap'],
  ['🏃', 'Parkrun + fry-up', 'Free 5k on Saturday morning. You’ve earned the breakfast.', 1, 'Morning', 'active cheap'],
  ['🧠', 'Pub quiz team', 'Pick a stupid team name. Go every week for a month.', 1, 'Evening', 'night compete'],
  ['🌲', 'Forest walk + pub lunch', 'The easy one for when everyone’s knackered.', 1, 'Half day', 'out chill'],
  ['🛶', 'Canal boat day', 'Hire a day boat, load the snacks, cruise at 4mph.', 3, 'Day', 'trip chill'],
  ['🪓', 'Axe throwing or archery', 'Find out who in the group is a menace.', 2, '2 hours', 'compete'],
  ['🎤', 'Karaoke room', 'Private room. Everyone sings. No backing out.', 2, 'Night', 'night'],
  ['🚗', 'Epic drive', 'Pick a famous road from Epic drives, stop for photos and food.', 2, 'Day', 'trip'],
  ['🏖️', 'Beach day', 'Footy on the sand, a freezing dip, fish & chips.', 1, 'Day', 'out trip'],
  ['⛰️', 'Climb a big one', 'Pick a proper peak, get fit for it, celebrate at the top.', 1, 'Day', 'out active trip'],
  ['🎭', 'Gig or comedy night', 'Find something local and buy tickets in the group chat right now.', 2, 'Night', 'night'],
  ['🛒', 'Supermarket sweep', '£5 each, 10 minutes, best snack board wins.', 1, '2 hours', 'cheap compete food'],
  ['🌶️', 'Hot wing challenge', 'Work up the heat scale. Milk on standby.', 2, 'Evening', 'food compete'],
  ['🍺', 'New pub every week', 'Never been? Go. Rate it. Keep a league table.', 1, 'Evening', 'night'],
  ['📺', 'Big match day', 'Book a table somewhere with a big screen and go early.', 2, 'Evening', 'night'],
  ['🥏', 'Picnic + frisbee', 'Summer classic. Bring a speaker and a ball.', 1, 'Half day', 'out cheap chill'],
  ['🏰', 'Castle explore', 'Old stones, a flask and stupid photos.', 1, 'Half day', 'out trip'],
  ['🏺', 'Pottery or paint night', 'Laugh at everyone’s attempt. Keep them forever.', 2, '2 hours', 'chill'],
  ['🛷', 'Snow day', 'First snow of the year: sledges, snowball fight, hot chocolate.', 1, 'Half day', 'out cheap'],
  ['🎢', 'Theme park day', 'Queue, scream, repeat. Go on the big one.', 3, 'Day', 'trip'],
  ['🌲', 'High ropes / treetop course', 'Zip wires and wobbly bridges. Banter guaranteed.', 3, 'Half day', 'active out'],
  ['🌮', 'Try a new cuisine', 'Ethiopian, Korean, Georgian… something nobody’s had before.', 2, 'Evening', 'food night'],
  ['📸', 'Photo scavenger hunt', 'List of 20 silly photos, two teams, two hours. Winners pick dinner.', 1, '2 hours', 'cheap compete'],
  ['🏋️', 'Gym session together', 'Push each other. Undo it all with a takeaway.', 1, '2 hours', 'active'],
  ['☕', 'Coffee walk', 'The low-energy option. Still counts as hanging out.', 1, '2 hours', 'chill cheap'],
  ['🏡', 'Weekend away', 'Split a cheap cottage between everyone. Board games, a big walk, a roast.', 3, 'Weekend', 'trip'],
  ['🎱', 'Snooker hall night', 'Rack ’em up. Best of five decides who drives next time.', 1, 'Evening', 'compete night'],
];
export const MISSION_TAGS = [['', '🎲 All'], ['cheap', '💸 Cheap'], ['out', '🥾 Outdoors'], ['food', '🍔 Food'], ['night', '🌙 Nights'], ['compete', '🏁 Competitive'], ['trip', '🏕️ Trips'], ['chill', '🛋️ Chill']];

// Famous UK roads worth a day out. [name, area, why, lat, lon]
export const DRIVES = [
  ['Hardknott & Wrynose Pass', 'Lake District', 'England’s steepest road. Hairpins, 1-in-3 climbs and a Roman fort at the top.', 54.404, -3.206],
  ['Kirkstone Pass', 'Lake District', 'Highest pass in the Lakes. Pint at the Kirkstone Pass Inn at the top.', 54.4655, -2.9208],
  ['Honister Pass', 'Lake District', 'Slate mine at the summit, Buttermere waiting at the bottom.', 54.511, -3.199],
  ['Newlands Pass', 'Lake District', 'Quiet, gorgeous and it drops you right into Buttermere.', 54.548, -3.237],
  ['Buttertubs Pass', 'Yorkshire Dales', 'Tour de France climb between Hawes and Swaledale.', 54.3355, -2.214],
  ['Rosedale Chimney', 'North York Moors', 'One of the steepest roads in the UK. Moorland for miles.', 54.37, -0.89],
  ['Snake Pass', 'Peak District', 'Twisty A57 over the moors, past Ladybower reservoir.', 53.433, -1.868],
  ['Winnats Pass', 'Peak District', 'Limestone gorge into Castleton. Unreal views from the top.', 53.34, -1.818],
  ['Cat and Fiddle', 'Peak District', 'The A537 from Macclesfield to Buxton, big moorland views.', 53.24, -2.0],
  ['Hartside Pass', 'North Pennines', 'A686 climb with views over to the Lakes.', 54.77, -2.55],
  ['Kielder Forest Drive', 'Northumberland', 'Twelve miles of forest track past the dark-sky observatory.', 55.23, -2.5],
  ['Northumberland Coast', 'Northumberland', 'Castle after castle: Bamburgh, Dunstanburgh, Lindisfarne.', 55.6, -1.71],
  ['Horseshoe Pass', 'North Wales', 'A542 above Llangollen with a café at the top.', 53.017, -3.203],
  ['Llanberis Pass', 'Snowdonia', 'Between the mountains to the foot of Snowdon.', 53.091, -4.06],
  ['Evo Triangle', 'North Wales', 'Famous driving loop near Cerrigydrudion.', 53.03, -3.48],
  ['Black Mountain Pass', 'Brecon Beacons', 'The A4069 “Top Gear road”, huge sweeping bends.', 51.867, -3.8],
  ['Elan Valley', 'Mid Wales', 'Dams, reservoirs and completely empty roads.', 52.27, -3.57],
  ['Wye Valley', 'Monmouth to Chepstow', 'River gorge road past Tintern Abbey.', 51.697, -2.677],
  ['Cheddar Gorge', 'Somerset', 'Through England’s biggest gorge. Cheese at the bottom.', 51.283, -2.76],
  ['Porlock Hill & Exmoor', 'Somerset & Devon', 'Steep climbs and coastal moorland views.', 51.21, -3.63],
  ['Dartmoor B3212', 'Devon', 'Wild moorland, tors and ponies everywhere.', 50.57, -3.92],
  ['Atlantic Highway', 'Cornwall & Devon', 'The A39 coastal run past the surf beaches.', 50.95, -4.4],
  ['Box Hill Zig Zag', 'Surrey', 'Famous hairpins with a café at the top.', 51.256, -0.31],
  ['Devil’s Dyke', 'South Downs', 'Chalk hills and big views above Brighton.', 50.885, -0.212],
  ['Glencoe', 'Highlands', 'The A82 through the glen past Buachaille Etive Mòr. Mental.', 56.68, -5.02],
  ['Rest and Be Thankful', 'Argyll', 'A83 hairpins above Loch Long.', 56.228, -4.86],
  ['Old Military Road', 'Cairngorms', 'The A93: highest main road in Britain.', 56.88, -3.42],
  ['Bealach na Bà', 'Applecross', 'The UK’s greatest climb: 1-in-5 hairpins over to Applecross.', 57.418, -5.718],
  ['North Coast 500', 'Highlands', 'The big one. 500 miles starting in Inverness.', 57.48, -4.225],
  ['Causeway Coastal Route', 'Northern Ireland', 'Cliffs, the Giant’s Causeway and the Dark Hedges.', 55.24, -6.51],
];

// What to ask OpenStreetMap for. R = search radius in metres.
const OSM = {
  food: { R: 6000, q: ['nwr["amenity"="restaurant"]["name"]'] },
  cafe: { R: 6000, q: ['nwr["amenity"="cafe"]["name"]'] },
  pub: { R: 6000, q: ['nwr["amenity"~"^(pub|bar|biergarten)$"]["name"]'] },
  fun: { R: 25000, q: [
    'nwr["leisure"~"^(bowling_alley|amusement_arcade|escape_game|trampoline_park|miniature_golf|ice_rink|water_park)$"]["name"]',
    'nwr["sport"~"^(karting|paintball|laser_tag|archery|climbing_adventure)$"]["name"]',
    'nwr["leisure"="sports_centre"]["sport"~"climbing"]["name"]',
    'nwr["amenity"="cinema"]["name"]',
    'nwr["tourism"~"^(theme_park|zoo|aquarium)$"]["name"]',
  ] },
  spots: { R: 80000, q: [
    'nwr["tourism"="viewpoint"]["name"]["wikidata"]',
    'nwr["natural"~"^(waterfall|peak|beach|cave_entrance|gorge|arch)$"]["name"]["wikidata"]',
    'nwr["waterway"="waterfall"]["name"]',
    'nwr["historic"~"^(castle|fort|ruins)$"]["name"]["wikidata"]',
  ] },
};
// Free public OpenStreetMap servers. If one is busy or slow, try the next.
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
export const CATS = [['missions', '🎯 Missions'], ['drives', '🚗 Epic drives'], ['spots', '🏞️ Sick spots'], ['fun', '🎳 Fun stuff'], ['food', '🍔 Food'], ['cafe', '☕ Cafés'], ['pub', '🍻 Pubs']];

const cap = (s) => String(s || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export function kindOf(t) {
  const cui = t.cuisine ? cap(t.cuisine.split(';')[0]) : '';
  if (t.amenity === 'restaurant') return ['🍽️', cui || 'Restaurant'];
  if (t.amenity === 'cafe') return ['☕', cui && !/^coffee/i.test(cui) ? `Café · ${cui}` : 'Café'];
  if (t.amenity === 'pub') return ['🍺', 'Pub'];
  if (t.amenity === 'bar') return ['🍸', 'Bar'];
  if (t.amenity === 'biergarten') return ['🍻', 'Beer garden'];
  if (t.amenity === 'cinema') return ['🎬', 'Cinema'];
  const L = { bowling_alley: ['🎳', 'Bowling'], amusement_arcade: ['🕹️', 'Arcade'], escape_game: ['🔐', 'Escape room'], trampoline_park: ['🤸', 'Trampoline park'], miniature_golf: ['⛳', 'Crazy golf'], ice_rink: ['⛸️', 'Ice rink'], water_park: ['🌊', 'Water park'] };
  if (L[t.leisure]) return L[t.leisure];
  const S = { karting: ['🏎️', 'Go-karts'], paintball: ['🎯', 'Paintball'], laser_tag: ['🔦', 'Laser tag'], archery: ['🏹', 'Archery'], climbing_adventure: ['🌲', 'High ropes'] };
  if (S[t.sport]) return S[t.sport];
  if (/climbing/.test(t.sport || '')) return ['🧗', 'Climbing'];
  const T = { theme_park: ['🎢', 'Theme park'], zoo: ['🦁', 'Zoo'], aquarium: ['🐠', 'Aquarium'], viewpoint: ['🌄', 'Viewpoint'] };
  if (t.natural === 'waterfall' || t.waterway === 'waterfall') return ['💦', 'Waterfall'];
  if (T[t.tourism]) return T[t.tourism];
  const N = { peak: ['⛰️', t.ele && +t.ele > 0 ? `Peak · ${Math.round(+t.ele)}m` : 'Peak'], beach: ['🏖️', 'Beach'], cave_entrance: ['🕳️', 'Cave'], gorge: ['🏞️', 'Gorge'], arch: ['🪨', 'Rock arch'] };
  if (N[t.natural]) return N[t.natural];
  const H = { castle: ['🏰', 'Castle'], fort: ['🏯', 'Fort'], ruins: ['🏚️', 'Ruins'] };
  if (H[t.historic]) return H[t.historic];
  return ['📍', 'Spot'];
}
// How much of a "sick spot" it is: famous (has a Wikipedia page), tall, or a waterfall/castle/gorge.
function spotScore(t) {
  let s = (t.wikipedia ? 2 : 0) + (t.wikidata ? 1 : 0);
  if (t.natural === 'waterfall' || t.waterway === 'waterfall' || t.historic === 'castle' || t.natural === 'gorge') s += 1.5;
  if (t.tourism === 'viewpoint' || t.natural === 'beach' || t.natural === 'cave_entrance' || t.natural === 'arch') s += 1;
  if (t.natural === 'peak') s += Math.min(2, (+t.ele || 0) / 450);
  return s;
}
export function km(a, b) {
  const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// Rough travel time: roads wind (×1.3) and short trips are slower (towns) than long ones (A-roads, motorway).
export const driveMin = (d) => Math.round((d * 1.3) / Math.min(80, 30 + d * 0.9) * 60) + 4;
export function travel(d) {
  if (d < 1.2) return `${Math.max(2, Math.round(d * 1.3 / 5 * 60))} min walk`;
  const min = driveMin(d);
  return min < 60 ? `${min} min drive` : `${Math.floor(min / 60)}h${min % 60 >= 10 ? ` ${Math.round(min % 60 / 5) * 5}m` : ''} drive`;
}

// Cache answers on the phone so the tab is instant and we're kind to the free servers.
const cacheKey = (cat, pl) => `free_disc_${cat}_${(+pl.lat).toFixed(2)},${(+pl.lon).toFixed(2)}`;
export async function nearby(cat, pl) {
  const key = cacheKey(cat, pl), keep = cat === 'spots' || cat === 'fun' ? 7 * 864e5 : 3 * 864e5;
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < keep) return c.list; } catch {}
  const c = OSM[cat];
  const body = `[out:json][timeout:25];(${c.q.map((q) => `${q}(around:${c.R},${pl.lat},${pl.lon});`).join('')});out tags center 400;`;
  let els = null, why = '';
  for (const url of ENDPOINTS) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 30000);
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(body), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal });
      if (!r.ok) { why = String(r.status); continue; }
      const j = await r.json();
      // A busy server can answer "OK" with no places and a note saying it gave up: try the next one.
      if (!j.elements?.length && /error|timed out|out of memory|too busy/i.test(j.remark || '')) { why = 'busy'; continue; }
      els = j.elements || [];
      break;
    } catch (e) { why = e?.name === 'AbortError' ? 'slow' : 'net'; } finally { clearTimeout(timer); }
  }
  if (!els) throw new Error('places-down:' + why);
  const seen = new Map();
  for (const e of els) {
    const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!t.name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const [emoji, kind] = kindOf(t);
    const it = { name: String(t.name).slice(0, 60), emoji, kind, lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4,
      town: String(t['addr:town'] || t['addr:city'] || t['addr:village'] || '').slice(0, 40), score: spotScore(t) };
    it.d = km(pl, it);
    const k = it.name.toLowerCase();
    const old = seen.get(k);
    if (!old || (old.d > it.d + 3 && cat !== 'spots') || (cat === 'spots' && it.score > old.score)) seen.set(k, it);
  }
  let list = [...seen.values()];
  list = cat === 'spots' ? list.sort((a, b) => b.score - a.score || a.d - b.d).slice(0, 120) : list.sort((a, b) => a.d - b.d).slice(0, 60);
  // Only remember real answers, so one bad moment doesn't stick for days.
  if (list.length) try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), list })); } catch {}
  return list;
}
export const mapUrl = (it, near) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${it.name}${it.town ? `, ${it.town}` : near ? `, ${near}` : ''}`)}`;
export const coordsUrl = (lat, lon) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
