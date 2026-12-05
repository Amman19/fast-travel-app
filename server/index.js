// FAST TRAVEL API server. Express 5 + SQLite.
//   npm run server        -> http://localhost:3001/api
// In production it also serves the built app from dist/, so one process is
// the whole system.
import express from 'express';
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, seed, loadNetwork, hashPassword, checkPassword, publicUser, ticketOut, TICKET_SELECT, saveBus, deleteBus, reportOut } from './db.js';
import * as T from '../shared/transit.js';
import { aiAnswer, aiEnabled } from './ai.js';
import {
  ROLL_RE, MOBILE_RE, NAME_RE, TICKET_PRICE, TICKET_DEPARTURE, SESSION_MINUTES, DECLINED_TEST_NUMBER,
  PAYMENT_METHODS, ticketDays, isFriday, shuttleWindowOpen, shuttleFriday, dayKey,
} from '../shared/rules.js';

const PORT = Number(process.env.PORT || 3001);
// Demo mode lets the app's Settings switches force a declined payment, keep the
// shuttle window open and reset the data. Turn it off for real use: DEMO=0.
const DEMO = process.env.DEMO !== '0';

if (seed()) console.log('Database created and filled from seed.json');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));

// The app may be hosted on another address (e.g. GitHub Pages). It sends its
// session in the Authorization header, not a cookie, so CORS needs no credentials.
const ORIGIN = process.env.CORS_ORIGIN || '*';
app.use('/api', (req, res, next) => {
  res.set('Access-Control-Allow-Origin', ORIGIN);
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message || code);
    Object.assign(this, { status, code, fields });
  }
}
const bad = (code, message, fields) => new HttpError(400, code, message, fields);

// ---------- sessions ----------
const SESSION_MS = SESSION_MINUTES * 60 * 1000;

function auth(required, role) {
  return (req, _res, next) => {
    const token = (req.get('authorization') || '').replace(/^Bearer /, '');
    if (!token) {
      if (required) throw new HttpError(401, 'auth', 'Sign in first.');
      return next();
    }
    const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
    if (!s || Date.now() - s.last_seen > SESSION_MS) {
      if (s) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      if (required) throw new HttpError(401, 'session', 'Your session has ended. Sign in again.');
      return next();
    }
    db.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?').run(Date.now(), token);
    req.user = db.prepare('SELECT * FROM users WHERE roll = ?').get(s.roll);
    req.token = token;
    if (role && req.user.role !== role) throw new HttpError(403, 'forbidden', 'You do not have access to this.');
    next();
  };
}

const str = (v) => (typeof v === 'string' ? v : '');

// ---------- route data (no sign-in needed) ----------
app.get('/api/health', (_req, res) => res.json({ ok: true, demo: DEMO, chatbot: aiEnabled ? 'claude' : 'rules' }));

app.get('/api/stops', (req, res) => {
  res.json(T.suggestStops(loadNetwork(), str(req.query.q).slice(0, 60)));
});

app.get('/api/stops/suggested', (req, res) => {
  res.json(T.suggestedStops(loadNetwork(), str(req.query.q).slice(0, 60)));
});

app.get('/api/search', (req, res) => {
  const mode = req.query.mode === 'destination' ? 'destination' : 'stop';
  res.json(T.searchBuses(loadNetwork(), str(req.query.q).slice(0, 60), mode));
});

app.get('/api/stops/all', (_req, res) => {
  res.json(loadNetwork().stops.sort((a, b) => a.name.localeCompare(b.name)));
});

app.get('/api/buses', (_req, res) => {
  const net = loadNetwork();
  res.json(net.buses.map((b) => T.busDetails(net, b.number)));
});

app.get('/api/buses/:number', (req, res) => {
  const b = T.busDetails(loadNetwork(), req.params.number);
  if (!b) throw new HttpError(404, 'not_found', 'Bus not found.');
  res.json(b);
});

app.get('/api/announcements', (_req, res) => {
  res.json(db.prepare('SELECT id, title, body, date FROM announcements ORDER BY date DESC, created_at DESC').all());
});

// ---------- announcements (FR-11, UC-05) ----------
app.post('/api/admin/announcements', auth(true, 'admin'), (req, res) => {
  const title = str(req.body?.title).trim();
  const body = str(req.body?.body).trim();
  const fields = {};
  if (!title) fields.title = 'Enter a title.';
  else if (title.length > 60) fields.title = 'Keep the title under 60 characters.';
  if (!body) fields.body = 'Enter the announcement.';
  else if (body.length > 300) fields.body = 'Keep it under 300 characters.';
  if (Object.keys(fields).length) throw bad('validation', 'Check the highlighted fields.', fields);
  const a = { id: `a${Date.now().toString(36)}${randomInt(1000)}`, title, body, date: dayKey(new Date()) };
  db.prepare('INSERT INTO announcements (id, title, body, date, created_at) VALUES (?,?,?,?,?)').run(a.id, a.title, a.body, a.date, Date.now());
  res.status(201).json(a);
});

app.delete('/api/admin/announcements/:id', auth(true, 'admin'), (req, res) => {
  const r = db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
  if (r.changes === 0) throw new HttpError(404, 'not_found', 'Announcement not found.');
  res.json({ ok: true });
});

// ---------- chatbot (FR-06, FR-07) ----------
// The rule answer is always worked out. With an API key, Claude's answer is
// used in its place when it arrives in time; the buttons under the reply
// (View Route, Register now, Buy a ticket) still come from the rules.
app.post('/api/chat', auth(false), async (req, res) => {
  const started = Date.now();
  const q = str(req.body?.question).trim().slice(0, 300);
  if (!q) throw bad('validation', 'Type a question.');
  const net = loadNetwork();
  const firstName = req.user?.name.split(' ')[0];
  const rule = T.answer(net, q, { firstName });
  const ai = await aiAnswer(net, q, { firstName });
  let out = { ...rule, source: 'rules' };
  if (ai) {
    const mentioned = ai.match(/\bBus (\d{1,3})\b/);
    const bus = mentioned && T.busByNumber(net, mentioned[1]) ? mentioned[1] : rule.bus;
    out = { text: ai, bus, link: rule.link, source: 'claude' };
  }
  res.json({ ...out, ms: Date.now() - started });
});

// ---------- accounts ----------
app.post('/api/auth/signin', (req, res) => {
  const roll = str(req.body?.roll).trim().toUpperCase();
  const password = str(req.body?.password);
  const u = db.prepare('SELECT * FROM users WHERE roll = ?').get(roll);
  if (!u || !checkPassword(password, u.password_hash)) throw new HttpError(401, 'auth', 'Roll number or password is not correct.');
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE last_seen < ?').run(Date.now() - SESSION_MS);
  db.prepare('INSERT INTO sessions (token, roll, last_seen) VALUES (?,?,?)').run(token, u.roll, Date.now());
  res.json({ token, user: publicUser(u) });
});

app.post('/api/auth/signup', (req, res) => {
  const b = req.body || {};
  const f = { name: str(b.name).trim(), roll: str(b.roll).trim().toUpperCase(), mobile: str(b.mobile).trim(), password: str(b.password) };
  const fields = {};
  if (!f.name) fields.name = 'Enter your full name.';
  else if (!NAME_RE.test(f.name) || f.name.length > 60) fields.name = 'Use letters and spaces only.';
  if (!ROLL_RE.test(f.roll)) fields.roll = 'Enter your roll number like 24F-0001.';
  if (!MOBILE_RE.test(f.mobile)) fields.mobile = 'Enter an 11-digit mobile number, for example 03001234567.';
  if (f.password.length < 8 || f.password.length > 100) fields.password = 'Use at least 8 characters.';
  if (Object.keys(fields).length) throw bad('validation', 'Check the highlighted fields.', fields);
  if (db.prepare('SELECT 1 FROM users WHERE roll = ?').get(f.roll)) {
    throw new HttpError(409, 'exists', 'An account with this roll number already exists.', { roll: 'An account with this roll number already exists. Sign in instead.' });
  }
  // New accounts are hostel students; the transport office can change this later.
  db.prepare('INSERT INTO users (roll, name, mobile, password_hash, role, hostel) VALUES (?,?,?,?,?,1)').run(f.roll, f.name, f.mobile, hashPassword(f.password), 'student');
  res.status(201).json({ ok: true });
});

app.post('/api/auth/signout', auth(false), (req, res) => {
  if (req.token) db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.json({ ok: true });
});

app.get('/api/me', auth(true), (req, res) => res.json(publicUser(req.user)));

// ---------- Friday shuttle ----------
app.get('/api/shuttle', (req, res) => {
  res.json({ open: shuttleWindowOpen(), friday: shuttleFriday() });
});

app.post('/api/shuttle', auth(true), (req, res) => {
  const name = str(req.body?.name).trim();
  const roll = str(req.body?.roll).trim().toUpperCase();
  const fields = {};
  if (!name) fields.name = 'Enter your name.';
  else if (!NAME_RE.test(name) || name.length > 60) fields.name = 'Use letters and spaces only.';
  if (!ROLL_RE.test(roll)) fields.roll = 'Enter your roll number like 24F-0001.';
  else if (roll !== req.user.roll) fields.roll = 'You can only register yourself. Use your own roll number.';
  if (Object.keys(fields).length) throw bad('validation', 'Check the highlighted fields.', fields);
  if (!shuttleWindowOpen() && !(DEMO && req.body?.demoKeepOpen)) throw new HttpError(409, 'closed', 'Registration is closed. It opens again on Saturday.');
  const friday = shuttleFriday();
  const at = Date.now();
  db.prepare('INSERT INTO shuttle_registrations (roll, friday, name, created_at) VALUES (?,?,?,?) ON CONFLICT(roll, friday) DO UPDATE SET name = excluded.name, created_at = excluded.created_at')
    .run(roll, friday, name, at);
  res.status(201).json({ name, roll, friday, at });
});

// ---------- tickets ----------
// The payment gateway is simulated: there is no JazzCash, Easypaisa or card
// merchant account. The request waits like a real gateway and the test wallet
// number is always declined.
app.post('/api/tickets', auth(true), async (req, res) => {
  const u = req.user;
  if (u.role !== 'student' || !u.hostel) throw new HttpError(403, 'forbidden', 'Only hostel students can buy tickets.');
  const day = str(req.body?.day);
  const method = str(req.body?.method);
  const mobile = str(req.body?.mobile).trim();
  if (!ticketDays().includes(day)) throw bad('validation', 'Choose a travel day in the next seven days.');
  if (isFriday(day)) throw bad('validation', 'Tickets are not sold for Friday. Register for the Friday shuttle instead.');
  if (!PAYMENT_METHODS[method]) throw bad('validation', 'Choose a payment method.');
  if (method !== 'Card' && !MOBILE_RE.test(mobile)) throw bad('validation', 'Enter an 11-digit wallet number.', { mobile: 'Enter an 11-digit mobile number, for example 03001234567.' });
  const dup = db.prepare("SELECT id FROM tickets WHERE roll = ? AND day = ? AND status != 'rejected'").get(u.roll, day);
  if (dup) throw new HttpError(409, 'duplicate', 'You already have a ticket for this day.', { ticketId: dup.id });

  await new Promise((r) => setTimeout(r, 1500));
  if (mobile === DECLINED_TEST_NUMBER || (DEMO && req.body?.demoDecline)) throw new HttpError(402, 'payment', 'The payment was declined.');

  let id;
  do id = `FT-${randomInt(10000, 100000)}`; while (db.prepare('SELECT 1 FROM tickets WHERE id = ?').get(id));
  const reference = PAYMENT_METHODS[method] + String(randomInt(0, 1e8)).padStart(8, '0');
  db.prepare("INSERT INTO tickets (id, roll, day, departure, amount, method, reference, status, created_at) VALUES (?,?,?,?,?,?,?,'pending',?)")
    .run(id, u.roll, day, TICKET_DEPARTURE, TICKET_PRICE, method, reference, Date.now());
  res.status(201).json(ticketOut(db.prepare(`${TICKET_SELECT} WHERE t.id = ?`).get(id)));
});

app.get('/api/tickets', auth(true), (req, res) => {
  res.json(db.prepare(`${TICKET_SELECT} WHERE t.roll = ? ORDER BY t.day`).all(req.user.roll).map(ticketOut));
});

app.get('/api/tickets/:id', auth(true), (req, res) => {
  const t = db.prepare(`${TICKET_SELECT} WHERE t.id = ?`).get(req.params.id);
  // A student sees only their own tickets; the same "not found" hides whether others exist.
  if (!t || (req.user.role !== 'admin' && t.roll !== req.user.roll)) throw new HttpError(404, 'not_found', 'Ticket not found.');
  res.json(ticketOut(t));
});

// ---------- admin ----------
app.get('/api/admin/tickets', auth(true, 'admin'), (_req, res) => {
  res.json(db.prepare(`${TICKET_SELECT} ORDER BY t.created_at`).all().map(ticketOut));
});

app.post('/api/admin/tickets/:id/decision', auth(true, 'admin'), (req, res) => {
  const status = str(req.body?.status);
  const reason = str(req.body?.reason).trim();
  if (status !== 'confirmed' && status !== 'rejected') throw bad('validation', 'Choose confirm or reject.');
  if (status === 'rejected' && !reason) throw bad('validation', 'Add a reason so the student knows why.', { reason: 'Add a reason so the student knows why.' });
  if (reason.length > 120) throw bad('validation', 'Keep the reason under 120 characters.', { reason: 'Keep the reason under 120 characters.' });
  // Only a pending ticket can be decided, so two admins cannot overwrite each other.
  const r = db.prepare("UPDATE tickets SET status = ?, reason = ?, decided_at = ? WHERE id = ? AND status = 'pending'")
    .run(status, status === 'rejected' ? reason : null, Date.now(), req.params.id);
  const t = db.prepare(`${TICKET_SELECT} WHERE t.id = ?`).get(req.params.id);
  if (!t) throw new HttpError(404, 'not_found', 'Request not found.');
  if (r.changes === 0) throw new HttpError(409, 'decided', `This ticket was already ${t.status}.`, { ticket: ticketOut(t) });
  res.json(ticketOut(t));
});

// ---------- reports of wrong information (FR-13, UC-06) ----------
const REPORT_TYPES = ['timing', 'stop', 'driver', 'other'];

app.post('/api/reports', auth(false), (req, res) => {
  const bus = str(req.body?.bus);
  const type = str(req.body?.type);
  const comment = str(req.body?.comment).trim();
  const fields = {};
  if (!db.prepare('SELECT 1 FROM buses WHERE number = ?').get(bus)) throw new HttpError(404, 'not_found', 'Bus not found.');
  if (!REPORT_TYPES.includes(type)) fields.type = 'Choose what is wrong.';
  if (type === 'other' && !comment) fields.comment = 'Tell us what is wrong.';
  if (comment.length > 300) fields.comment = 'Keep it under 300 characters.';
  if (Object.keys(fields).length) throw bad('validation', 'Check the highlighted fields.', fields);
  const r = db.prepare('INSERT INTO reports (bus_number, type, comment, roll, created_at) VALUES (?,?,?,?,?)').run(bus, type, comment, req.user?.roll || null, Date.now());
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

const REPORT_SELECT = 'SELECT r.*, u.name FROM reports r LEFT JOIN users u ON u.roll = r.roll';

app.get('/api/admin/reports', auth(true, 'admin'), (_req, res) => {
  res.json(db.prepare(`${REPORT_SELECT} ORDER BY r.created_at DESC`).all().map(reportOut));
});

app.post('/api/admin/reports/:id/resolve', auth(true, 'admin'), (req, res) => {
  const r = db.prepare("UPDATE reports SET status = 'resolved', resolved_at = ? WHERE id = ? AND status = 'open'").run(Date.now(), Number(req.params.id));
  const row = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(Number(req.params.id));
  if (!row) throw new HttpError(404, 'not_found', 'Report not found.');
  if (r.changes === 0) throw new HttpError(409, 'decided', 'This report was already resolved.', { report: reportOut(row) });
  res.json(reportOut(row));
});

// ---------- route management (FR-10, UC-04) ----------
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function checkBus(body, isNew) {
  const net = loadNetwork();
  const number = str(body?.number).trim();
  const stops = Array.isArray(body?.stops) ? body.stops.map(str) : [];
  const offsets = Array.isArray(body?.offsets) ? body.offsets.map(Number) : [];
  const departures = Array.isArray(body?.departures) ? body.departures.map((t) => str(t).trim()) : [];
  const returns = Array.isArray(body?.returns) ? body.returns.map((t) => str(t).trim()) : [];
  const driver = { name: str(body?.driver?.name).trim(), phone: str(body?.driver?.phone).trim() };
  const fields = {};
  if (isNew) {
    if (!/^\d{1,3}$/.test(number)) fields.number = 'Use a bus number of 1 to 3 digits.';
    else if (net.buses.some((b) => b.number === String(Number(number)))) fields.number = `Bus ${Number(number)} already exists.`;
  }
  if (stops.length < 2 || stops.length > 20) fields.stops = 'A route needs between 2 and 20 stops.';
  else if (stops.some((id) => !net.stops.some((x) => x.id === id))) fields.stops = 'Choose every stop from the list.';
  else if (new Set(stops).size !== stops.length) fields.stops = 'Each stop can appear only once on a route.';
  else if (offsets.length !== stops.length || offsets.some((m) => !Number.isInteger(m)) || offsets[0] !== 0
    || offsets.some((m, i) => i > 0 && m <= offsets[i - 1]) || offsets[offsets.length - 1] > 240) {
    fields.stops = 'Minutes must start at 0 at the first stop and go up at every stop, up to 240.';
  }
  if (departures.length > 20) fields.departures = 'Add at most 20 departure times.';
  else if (departures.some((t) => !TIME_RE.test(t))) fields.departures = 'Write each time as HH:MM, for example 07:15.';
  else if (new Set(departures).size !== departures.length) fields.departures = 'Each departure time can appear only once.';
  if (returns.length > 20) fields.returns = 'Add at most 20 evening times.';
  else if (returns.some((t) => !TIME_RE.test(t))) fields.returns = 'Write each time as HH:MM, for example 16:30.';
  else if (new Set(returns).size !== returns.length) fields.returns = 'Each evening time can appear only once.';
  if (!driver.name || !NAME_RE.test(driver.name) || driver.name.length > 60) fields.driverName = 'Enter the driver’s name using letters and spaces.';
  if (!MOBILE_RE.test(driver.phone)) fields.driverPhone = 'Enter an 11-digit mobile number, for example 03001234567.';
  if (Object.keys(fields).length) throw bad('validation', 'Check the highlighted fields.', fields);
  return { number: isNew ? String(Number(number)) : undefined, stops, offsets, departures: [...departures].sort(), returns: [...returns].sort(), driver };
}

app.post('/api/admin/buses', auth(true, 'admin'), (req, res) => {
  const bus = checkBus(req.body, true);
  saveBus(bus, true);
  res.status(201).json(T.busDetails(loadNetwork(), bus.number));
});

app.put('/api/admin/buses/:number', auth(true, 'admin'), (req, res) => {
  const number = req.params.number;
  if (!db.prepare('SELECT 1 FROM buses WHERE number = ?').get(number)) throw new HttpError(404, 'not_found', 'Bus not found.');
  saveBus({ ...checkBus(req.body, false), number }, false);
  res.json(T.busDetails(loadNetwork(), number));
});

app.delete('/api/admin/buses/:number', auth(true, 'admin'), (req, res) => {
  if (!db.prepare('SELECT 1 FROM buses WHERE number = ?').get(req.params.number)) throw new HttpError(404, 'not_found', 'Bus not found.');
  deleteBus(req.params.number);
  res.json({ ok: true });
});

// ---------- demo ----------
app.post('/api/demo/reset', (_req, res) => {
  if (!DEMO) throw new HttpError(404, 'not_found', 'Not found.');
  seed({ force: true });
  res.json({ ok: true });
});

app.use('/api', () => { throw new HttpError(404, 'not_found', 'Not found.'); });

// ---------- the built app ----------
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (existsSync(dist)) app.use(express.static(dist));

// ---------- errors ----------
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message, fields: err.fields });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'validation', message: 'The request was not valid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'server', message: 'Something went wrong on our side.' });
});

app.listen(PORT, () => console.log(`FAST TRAVEL API on http://localhost:${PORT}/api${DEMO ? ' (demo mode)' : ''}`));
