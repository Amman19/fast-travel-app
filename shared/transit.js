// Route and timetable logic. Pure functions over a "network" object:
// { stops: [{id,name,x,y}], buses: [{number,stops,offsets,departures,returns}], famousPlaces: [{name,stopId}] }.
// departures: morning trips from the first stop to FAST Campus.
// returns: evening trips leaving FAST Campus (the last stop) and running the route backwards.
// The server runs them on data from the database; the app uses the time
// helpers to draw timings.

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function fmtTime(mins) {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

export function nowMinutes(d = new Date()) {
  return d.getHours() * 60 + d.getMinutes();
}

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export const stopById = (net, id) => net.stops.find((s) => s.id === id);
export const busByNumber = (net, n) => net.buses.find((b) => b.number === String(n));
export const busesAtStop = (net, stopId) => net.buses.filter((b) => b.stops.includes(stopId)).map((b) => b.number);
export const findStop = (net, query) => net.stops.find((s) => norm(s.name) === norm(query)) || null;

// Next time a bus reaches a stop today; after the last trip, the first trip
// tomorrow with tomorrow: true.
export function nextAtStop(bus, stopId, now = nowMinutes()) {
  const i = bus.stops.indexOf(stopId);
  if (i < 0 || bus.departures.length === 0) return null;
  const times = bus.departures.map((d) => toMinutes(d) + bus.offsets[i]);
  const next = times.find((t) => t >= now);
  if (next !== undefined) return { mins: next, inMins: next - now, tomorrow: false };
  return { mins: times[0], inMins: null, tomorrow: true };
}

// Evening trips: minutes from campus to a stop when the route is run backwards.
export const minutesFromCampus = (bus, stopId) => bus.offsets[bus.offsets.length - 1] - bus.offsets[bus.stops.indexOf(stopId)];

// Next evening trip reaching a stop, in the same shape as nextAtStop.
export function nextReturnAtStop(bus, stopId, now = nowMinutes()) {
  const i = bus.stops.indexOf(stopId);
  if (i < 0 || !bus.returns?.length) return null;
  const times = bus.returns.map((d) => toMinutes(d) + minutesFromCampus(bus, stopId));
  const next = times.find((t) => t >= now);
  if (next !== undefined) return { mins: next, inMins: next - now, tomorrow: false };
  return { mins: times[0], inMins: null, tomorrow: true };
}

// Every time a bus is at one stop today: morning and evening.
export function timesAtStop(bus, stopId) {
  const i = bus.stops.indexOf(stopId);
  if (i < 0) return { morning: [], evening: [] };
  return {
    morning: bus.departures.map((d) => toMinutes(d) + bus.offsets[i]),
    evening: (bus.returns || []).map((d) => toMinutes(d) + minutesFromCampus(bus, stopId)),
  };
}

// Edit distance, used to suggest stops for a misspelt search (S-09).
function distance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function suggestStops(net, query) {
  const q = norm(query);
  if (!q) return [];
  return net.stops.filter((s) => norm(s.name).includes(q)).slice(0, 5).map((s) => ({ ...s, buses: busesAtStop(net, s.id) }));
}

export function suggestedStops(net, query) {
  const q = norm(query);
  const nearby = net.stops
    .filter((s) => s.id !== 'fast-campus')
    .map((s) => ({ ...s, score: distance(q, norm(s.name)), buses: busesAtStop(net, s.id) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 3);
  const famous = net.famousPlaces.map((p) => ({ ...p, stop: stopById(net, p.stopId), buses: busesAtStop(net, p.stopId) }));
  return { nearby, famous };
}

// mode 'stop': buses that stop here on the way to campus.
// mode 'destination': buses that reach the place.
export function searchBuses(net, query, mode, now) {
  const stop = findStop(net, query);
  if (!stop) return { stop: null, results: [] };
  const results = net.buses
    .filter((b) => b.stops.includes(stop.id) && b.departures.length > 0)
    .map((b) => {
      const at = mode === 'destination' ? b.stops[0] : stop.id;
      return {
        number: b.number,
        from: stopById(net, b.stops[0]).name,
        to: mode === 'destination' ? stop.name : stopById(net, b.stops[b.stops.length - 1]).name,
        next: nextAtStop(b, at, now),
      };
    })
    .sort((a, b) => (a.next.tomorrow - b.next.tomorrow) || a.next.mins - b.next.mins);
  return { stop, results };
}

export function busDetails(net, number) {
  const b = busByNumber(net, number);
  if (!b) return null;
  const stops = b.stops.map((id) => stopById(net, id));
  return { ...b, stopsFull: stops, from: stops[0].name, to: stops[stops.length - 1].name, minutes: b.offsets[b.offsets.length - 1] };
}

// S-08 chatbot rules. They answer from the route data, so they are always
// right about the timetable; server/ai.js can put a Claude answer in front of
// them when an API key is set. firstName personalises the fallback reply.
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const phone = (p) => p.replace(/^(\d{4})(\d{7})$/, '$1 $2');
function whenText(n) {
  if (n.tomorrow) return `at ${fmtTime(n.mins)} tomorrow`;
  if (n.inMins === 0) return `at ${fmtTime(n.mins)}, now`;
  return `at ${fmtTime(n.mins)}, in ${n.inMins} minute${n.inMins === 1 ? '' : 's'}`;
}

export function answer(net, question, { firstName, now = nowMinutes() } = {}) {
  const text = question.toLowerCase();
  const homeStop = findStop(net, 'Peoples Colony');
  const busMatch = text.match(/\b(?:bus|route|no\.?|number)\s*#?\s*(\d{1,3})\b/) || text.match(/\b(\d{1,3})\b(?!\s*(?::|am|pm|min))/);
  const bus = busMatch ? busByNumber(net, busMatch[1]) : null;
  const stops = [...net.stops].sort((a, b) => b.name.length - a.name.length);
  let stop = stops.find((s) => text.includes(s.name.toLowerCase()));
  if (!stop) {
    const place = net.famousPlaces.find((p) => text.includes(p.name.toLowerCase()));
    if (place) stop = stopById(net, place.stopId);
  }
  if (stop?.id === 'fast-campus' && /\b(from|leave|leaving)\b.*campus/.test(text)) stop = null; // "from campus" names the start, not the stop
  const evening = /evening|return|go(ing)? (back )?home|back home|way back|leav(e|es|ing) (fast )?campus|from (fast )?campus|after (class|classes|uni)|afternoon/.test(text);
  const busesHere = (s) => net.buses.filter((b) => b.stops.includes(s.id));
  const link = (b) => ({ bus: b.number });

  if (/friday|shuttle/.test(text)) {
    return { text: 'The Friday shuttle needs registration only. Register from the Friday Shuttle banner on Home before Thursday 6 PM.', link: { label: 'Register now', to: '/shuttle' } };
  }
  if (/ticket|hostel|price|cost|fare|pay/.test(text)) {
    return { text: 'Hostel students can buy a ticket for the 5:00 PM bus on any day except Friday. Each ticket costs Rs 300.', link: { label: 'Buy a ticket', to: '/ticket' } };
  }
  if (/driver|drives|contact|phone|call/.test(text)) {
    if (!bus) {
      const b = stop ? busesHere(stop) : [];
      if (b.length) return { text: b.map((x) => `Bus ${x.number}: ${x.driver?.name || 'no driver listed'}${x.driver?.phone ? `, ${phone(x.driver.phone)}` : ''}`).join('. ') + '.', bus: b[0].number };
      return { text: 'Which bus? For example, ask “Who drives Bus 12?”.' };
    }
    if (!bus.driver?.name) return { text: `No driver is listed for Bus ${bus.number} yet.`, ...link(bus) };
    return { text: `Bus ${bus.number} is driven by ${bus.driver.name}. You can call ${phone(bus.driver.phone)} from the bus details page.`, ...link(bus) };
  }
  if (bus && /how many stops|which stops|what stops|list of stops|stops of|stops on|route of|where does|path/.test(text)) {
    const names = bus.stops.map((id) => stopById(net, id).name);
    return { text: `Bus ${bus.number} has ${names.length} stops: ${list(names)}.`, ...link(bus) };
  }
  if (/how long|how many min|duration|travel time|minutes to/.test(text) && (bus || stop)) {
    const b = bus || busesHere(stop)[0];
    const s = stop && b.stops.includes(stop.id) ? stop : stopById(net, b.stops[0]);
    const mins = b.offsets[b.offsets.length - 1] - b.offsets[b.stops.indexOf(s.id)];
    return { text: `Bus ${b.number} takes about ${mins} minutes from ${s.name} to ${stopById(net, b.stops[b.stops.length - 1]).name}.`, ...link(b) };
  }
  if (evening) {
    const s = stop || homeStop;
    const cands = (bus ? [bus] : busesHere(s)).filter((b) => b.stops.includes(s.id));
    if (bus && !cands.length) return { text: `Bus ${bus.number} does not stop at ${s.name}.`, ...link(bus) };
    const withTrips = cands.filter((b) => b.returns?.length);
    if (!withTrips.length) return { text: `${cands.length ? list(cands.map((b) => `Bus ${b.number}`)) : 'No bus'} ${cands.length > 1 ? 'have' : 'has'} no evening trips to ${s.name}.`, bus: cands[0]?.number };
    const parts = withTrips.map((b) => ({ b, n: nextReturnAtStop(b, s.id, now) })).sort((x, y) => (x.n.tomorrow - y.n.tomorrow) || x.n.mins - y.n.mins);
    const [first, ...rest] = parts;
    const leaves = fmtTime(toMinutes(first.b.returns.find((t) => toMinutes(t) + minutesFromCampus(first.b, s.id) === first.n.mins)));
    return { text: `In the evening, Bus ${first.b.number} leaves FAST Campus at ${leaves} and reaches ${s.name} ${whenText(first.n)}.${rest.length ? ` ${list(rest.map((p) => `Bus ${p.b.number} ${p.n.tomorrow ? 'tomorrow ' : ''}at ${fmtTime(p.n.mins)}`))} also go${rest.length > 1 ? '' : 'es'} there.` : ''}`, ...link(first.b) };
  }
  if (/first|earliest|last|latest/.test(text) && (bus || stop)) {
    const b = bus || busesHere(stop).find((x) => x.departures.length) || busesHere(stop)[0];
    if (!b) return { text: `No bus stops at ${stop.name}.` };
    const s = stop && b.stops.includes(stop.id) ? stop : stopById(net, b.stops.includes(homeStop.id) ? homeStop.id : b.stops[0]);
    const t = timesAtStop(b, s.id).morning;
    if (!t.length) return { text: `Bus ${b.number} has no trips today.`, ...link(b) };
    const last = /last|latest/.test(text);
    return { text: `The ${last ? 'last' : 'first'} morning trip of Bus ${b.number} reaches ${s.name} at ${fmtTime(last ? t[t.length - 1] : t[0])}.${last && b.returns?.length ? ` In the evening it leaves FAST Campus at ${list(b.returns.map((x) => fmtTime(toMinutes(x))))}.` : ''}`, ...link(b) };
  }
  if (/which bus|what bus|buses|goes to|go to|reach|get to|stop at|stops at/.test(text) && stop && !bus) {
    const serving = busesHere(stop);
    if (!serving.length) return { text: `No bus stops at ${stop.name}.` };
    const running = serving.filter((b) => b.departures.length);
    if (!running.length) return { text: `${list(serving.map((b) => `Bus ${b.number}`))} ${serving.length > 1 ? 'stop' : 'stops'} at ${stop.name}, but ${serving.length > 1 ? 'they have' : 'it has'} no trips today.`, bus: serving[0].number };
    const next = running.map((b) => ({ b, n: nextAtStop(b, stop.id, now) })).sort((x, y) => (x.n.tomorrow - y.n.tomorrow) || x.n.mins - y.n.mins)[0];
    if (running.length === 1) return { text: `Bus ${next.b.number} goes to ${stop.name}. It is next there ${whenText(next.n)}.`, ...link(next.b) };
    return { text: `${list(running.map((b) => `Bus ${b.number}`))} go to ${stop.name}. The next one is Bus ${next.b.number}, ${whenText(next.n)}.`, ...link(next.b) };
  }
  if (bus || /when|arrive|time|next|come|coming|schedule|timing/.test(text)) {
    const b = bus || busByNumber(net, '12') || net.buses[0];
    if (stop && !b.stops.includes(stop.id)) return { text: `Bus ${b.number} does not stop at ${stop.name}. ${busesHere(stop).length ? `${list(busesHere(stop).map((x) => `Bus ${x.number}`))} ${busesHere(stop).length > 1 ? 'do' : 'does'}.` : ''}`.trim(), ...link(b) };
    const s = stop || stopById(net, b.stops.includes(homeStop.id) ? homeStop.id : b.stops[0]);
    if (b.departures.length === 0) return { text: `Bus ${b.number} has no trips today.`, ...link(b) };
    const n = nextAtStop(b, s.id, now);
    return { text: `Bus ${b.number} reaches ${s.name} ${whenText(n)}.`, ...link(b) };
  }
  if (stop) {
    const l = busesAtStop(net, stop.id);
    return { text: l.length ? `${stop.name} is served by ${list(l.map((n) => `Bus ${n}`))}.` : `No bus stops at ${stop.name}.`, bus: l[0] };
  }
  return { text: `I can help with bus numbers, stops, morning and evening times and drivers${firstName ? `, ${firstName}` : ''}. Try “When does Bus 12 reach Peoples Colony?”` };
}
