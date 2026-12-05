// SQLite database (Node's built-in node:sqlite, no native add-on to compile).
// The file is created on first run and filled from seed.json.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayKey } from '../shared/rules.js';

const here = dirname(fileURLToPath(import.meta.url));
const DB_FILE = process.env.DB_FILE || join(here, 'data', 'fast-travel.db');
if (DB_FILE !== ':memory:') mkdirSync(dirname(DB_FILE), { recursive: true });

export const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
const hadReturns = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'returns'").get();

db.exec(`
CREATE TABLE IF NOT EXISTS stops (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  x    INTEGER NOT NULL,
  y    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS buses (
  number       TEXT PRIMARY KEY,
  driver_name  TEXT NOT NULL DEFAULT '',
  driver_phone TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS bus_stops (
  bus_number TEXT NOT NULL REFERENCES buses(number),
  stop_id    TEXT NOT NULL REFERENCES stops(id),
  seq        INTEGER NOT NULL,
  offset_min INTEGER NOT NULL,           -- minutes after the bus leaves its first stop
  PRIMARY KEY (bus_number, seq)
);
CREATE TABLE IF NOT EXISTS departures (
  bus_number TEXT NOT NULL REFERENCES buses(number),
  time       TEXT NOT NULL,              -- HH:MM, from the first stop
  PRIMARY KEY (bus_number, time)
);
CREATE TABLE IF NOT EXISTS returns (       -- evening trips (FR-03)
  bus_number TEXT NOT NULL REFERENCES buses(number),
  time       TEXT NOT NULL,              -- HH:MM, leaving FAST Campus; the route is run backwards
  PRIMARY KEY (bus_number, time)
);
CREATE TABLE IF NOT EXISTS famous_places (
  name    TEXT PRIMARY KEY,
  stop_id TEXT NOT NULL REFERENCES stops(id)
);
CREATE TABLE IF NOT EXISTS announcements (
  id    TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body  TEXT NOT NULL,
  date  TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS users (
  roll          TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  mobile        TEXT NOT NULL,
  password_hash TEXT NOT NULL,           -- scrypt, "salt:hash" in hex
  role          TEXT NOT NULL CHECK (role IN ('student', 'admin')),
  hostel        INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
  token     TEXT PRIMARY KEY,
  roll      TEXT NOT NULL REFERENCES users(roll) ON DELETE CASCADE,
  last_seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
  id         TEXT PRIMARY KEY,
  roll       TEXT NOT NULL REFERENCES users(roll),
  day        TEXT NOT NULL,              -- YYYY-MM-DD
  departure  TEXT NOT NULL,
  amount     INTEGER NOT NULL,
  method     TEXT NOT NULL,
  reference  TEXT NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'rejected')),
  reason     TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
CREATE INDEX IF NOT EXISTS tickets_roll ON tickets(roll);
CREATE TABLE IF NOT EXISTS reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  bus_number TEXT NOT NULL,              -- kept even if the bus is later deleted
  type       TEXT NOT NULL CHECK (type IN ('timing', 'stop', 'driver', 'other')),
  comment    TEXT NOT NULL DEFAULT '',
  roll       TEXT REFERENCES users(roll) ON DELETE SET NULL,  -- empty when sent without signing in
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE TABLE IF NOT EXISTS shuttle_registrations (
  roll       TEXT NOT NULL REFERENCES users(roll),
  friday     TEXT NOT NULL,              -- the Friday this registration is for
  name       TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (roll, friday)
);
`);

// Databases created before driver details existed get the two new columns.
const busCols = db.prepare('PRAGMA table_info(buses)').all().map((c) => c.name);
const annCols = db.prepare('PRAGMA table_info(announcements)').all().map((c) => c.name);
if (!annCols.includes('created_at')) db.exec('ALTER TABLE announcements ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0');
if (!busCols.includes('driver_name')) db.exec("ALTER TABLE buses ADD COLUMN driver_name TEXT NOT NULL DEFAULT ''");
if (!busCols.includes('driver_phone')) db.exec("ALTER TABLE buses ADD COLUMN driver_phone TEXT NOT NULL DEFAULT ''");
// Databases created before evening trips existed get them from seed.json.
if (!hadReturns) {
  const seedBuses = JSON.parse(readFileSync(join(here, 'seed.json'), 'utf8')).buses;
  const ins = db.prepare('INSERT OR IGNORE INTO returns (bus_number, time) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM buses WHERE number = ?)');
  seedBuses.forEach((b) => (b.returns || []).forEach((t) => ins.run(b.number, t, b.number)));
}

// ---------- passwords ----------
export function hashPassword(pw) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(pw, salt, 32).toString('hex')}`;
}
export function checkPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex');
  const b = scryptSync(pw, Buffer.from(salt, 'hex'), 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- seed ----------
export function tx(fn) {
  db.exec('BEGIN');
  try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
}

function seedTickets() {
  // Sample tickets for the test student, dated from today so the lists are never stale.
  const days = [];
  const d = new Date(); d.setHours(12, 0, 0, 0);
  while (days.length < 3) { d.setDate(d.getDate() + 1); if (d.getDay() !== 5) days.push(dayKey(d)); }
  const past = new Date(); past.setDate(past.getDate() - 6); if (past.getDay() === 5) past.setDate(past.getDate() - 1);
  const now = Date.now();
  const ins = db.prepare('INSERT INTO tickets (id, roll, day, departure, amount, method, reference, status, reason, created_at, decided_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  ins.run('FT-10421', '24F-0001', days[0], '5:00 PM', 300, 'Easypaisa', 'EP-83921047', 'confirmed', null, now - 86400000 * 2, now - 86400000);
  ins.run('FT-10433', '24F-0001', days[1], '5:00 PM', 300, 'JazzCash', 'JC-55120983', 'pending', null, now - 86400000, null);
  ins.run('FT-10437', '24F-0001', days[2], '5:00 PM', 300, 'Easypaisa', 'EP-83930112', 'rejected', 'Payment reference could not be matched.', now - 3600000 * 5, now - 3600000 * 2);
  ins.run('FT-10388', '24F-0001', dayKey(past), '5:00 PM', 300, 'Easypaisa', 'EP-83880560', 'confirmed', null, now - 86400000 * 9, now - 86400000 * 8);
}

export function seed({ force = false } = {}) {
  const has = db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0;
  if (has && !force) return false;
  const data = JSON.parse(readFileSync(join(here, 'seed.json'), 'utf8'));
  tx(() => {
    for (const t of ['reports', 'sessions', 'shuttle_registrations', 'tickets', 'users', 'announcements', 'famous_places', 'returns', 'departures', 'bus_stops', 'buses', 'stops']) db.exec(`DELETE FROM ${t}`);
    const st = db.prepare('INSERT INTO stops (id, name, x, y) VALUES (?,?,?,?)');
    data.stops.forEach((s) => st.run(s.id, s.name, s.x, s.y));
    const bu = db.prepare('INSERT INTO buses (number, driver_name, driver_phone) VALUES (?,?,?)');
    const bs = db.prepare('INSERT INTO bus_stops (bus_number, stop_id, seq, offset_min) VALUES (?,?,?,?)');
    const de = db.prepare('INSERT INTO departures (bus_number, time) VALUES (?,?)');
    const re = db.prepare('INSERT INTO returns (bus_number, time) VALUES (?,?)');
    for (const b of data.buses) {
      bu.run(b.number, b.driver?.name || '', b.driver?.phone || '');
      b.stops.forEach((s, i) => bs.run(b.number, s, i, b.offsets[i]));
      b.departures.forEach((t) => de.run(b.number, t));
      (b.returns || []).forEach((t) => re.run(b.number, t));
    }
    const fp = db.prepare('INSERT INTO famous_places (name, stop_id) VALUES (?,?)');
    data.famousPlaces.forEach((p) => fp.run(p.name, p.stopId));
    const an = db.prepare('INSERT INTO announcements (id, title, body, date) VALUES (?,?,?,?)');
    data.announcements.forEach((a) => an.run(a.id, a.title, a.body, a.date));
    const us = db.prepare('INSERT INTO users (roll, name, mobile, password_hash, role, hostel) VALUES (?,?,?,?,?,?)');
    data.users.forEach((u) => {
      // Test passwords come from environment variables, never from the code.
      // If one is not set, a random password is made and printed once in the server log.
      let pw = process.env[u.passwordEnv];
      if (!pw) {
        pw = randomBytes(9).toString('base64url');
        console.log(`${u.passwordEnv} is not set: test account ${u.roll} got the password ${pw}`);
      }
      us.run(u.roll, u.name, u.mobile, hashPassword(pw), u.role, u.hostel ? 1 : 0);
    });
    seedTickets();
  });
  return true;
}

// ---------- reads ----------
// The whole route network in the shape shared/transit.js expects. It is small
// (16 stops, 5 buses), so it is read fresh for each request.
export function loadNetwork() {
  const stops = db.prepare('SELECT id, name, x, y FROM stops').all().map((r) => ({ ...r }));
  const buses = db.prepare('SELECT number, driver_name, driver_phone FROM buses ORDER BY CAST(number AS INTEGER)').all().map(({ number, driver_name, driver_phone }) => {
    const rows = db.prepare('SELECT stop_id, offset_min FROM bus_stops WHERE bus_number = ? ORDER BY seq').all(number);
    const departures = db.prepare('SELECT time FROM departures WHERE bus_number = ? ORDER BY time').all(number).map((r) => r.time);
    const returns = db.prepare('SELECT time FROM returns WHERE bus_number = ? ORDER BY time').all(number).map((r) => r.time);
    return { number, stops: rows.map((r) => r.stop_id), offsets: rows.map((r) => r.offset_min), departures, returns, driver: { name: driver_name, phone: driver_phone } };
  });
  const famousPlaces = db.prepare('SELECT name, stop_id AS stopId FROM famous_places').all().map((r) => ({ ...r }));
  return { stops, buses, famousPlaces };
}

export const publicUser = (u) => u && { roll: u.roll, name: u.name, mobile: u.mobile, role: u.role, hostel: !!u.hostel };

export function ticketOut(t) {
  if (!t) return null;
  return {
    id: t.id, roll: t.roll, name: t.name, residence: t.hostel ? 'Hostel' : 'Day scholar', day: t.day, departure: t.departure,
    amount: t.amount, method: t.method, reference: t.reference, status: t.status, reason: t.reason || undefined,
    createdAt: t.created_at, decidedAt: t.decided_at || undefined,
  };
}

export const TICKET_SELECT = 'SELECT t.*, u.name, u.hostel FROM tickets t JOIN users u ON u.roll = t.roll';

// Replaces a bus's route, timings and driver in one transaction.
export function saveBus({ number, stops, offsets, departures, returns = [], driver }, isNew) {
  tx(() => {
    if (isNew) db.prepare('INSERT INTO buses (number, driver_name, driver_phone) VALUES (?,?,?)').run(number, driver.name, driver.phone);
    else db.prepare('UPDATE buses SET driver_name = ?, driver_phone = ? WHERE number = ?').run(driver.name, driver.phone, number);
    db.prepare('DELETE FROM bus_stops WHERE bus_number = ?').run(number);
    db.prepare('DELETE FROM departures WHERE bus_number = ?').run(number);
    const bs = db.prepare('INSERT INTO bus_stops (bus_number, stop_id, seq, offset_min) VALUES (?,?,?,?)');
    stops.forEach((s, i) => bs.run(number, s, i, offsets[i]));
    const de = db.prepare('INSERT INTO departures (bus_number, time) VALUES (?,?)');
    departures.forEach((t) => de.run(number, t));
    db.prepare('DELETE FROM returns WHERE bus_number = ?').run(number);
    const re = db.prepare('INSERT INTO returns (bus_number, time) VALUES (?,?)');
    returns.forEach((t) => re.run(number, t));
  });
}

export function deleteBus(number) {
  tx(() => {
    db.prepare('DELETE FROM bus_stops WHERE bus_number = ?').run(number);
    db.prepare('DELETE FROM departures WHERE bus_number = ?').run(number);
    db.prepare('DELETE FROM returns WHERE bus_number = ?').run(number);
    db.prepare('DELETE FROM buses WHERE number = ?').run(number);
  });
}

export function reportOut(r) {
  return r && { id: r.id, bus: r.bus_number, type: r.type, comment: r.comment, roll: r.roll || undefined, name: r.name || undefined,
    status: r.status, createdAt: r.created_at, resolvedAt: r.resolved_at || undefined };
}
