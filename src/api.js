// Client for the FAST TRAVEL API (server/index.js).
// In development Vite forwards /api to the server on port 3001. When the app is
// hosted somewhere else, build it with VITE_API_URL=https://your-server.
//
// The "Simulate no internet" and "Simulate server error" switches in Settings
// stop a request before it is sent, so those states can be shown in a demo
// without unplugging anything.
import { getState, setState } from './store.js';
import { shuttleWindowOpen } from '../shared/rules.js';

export { ROLL_RE, MOBILE_RE, NAME_RE, DECLINED_TEST_NUMBER } from '../shared/rules.js';
export { fmtTime, toMinutes, nextAtStop, nextReturnAtStop, timesAtStop } from '../shared/transit.js';

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api';

export class ApiError extends Error {
  // kind: 'offline' | 'server' | 'auth' | 'session' | 'validation' | 'payment' | 'exists'
  //       | 'duplicate' | 'closed' | 'decided' | 'forbidden' | 'not_found'
  constructor(kind, message, extra = {}) {
    super(message || kind);
    this.kind = kind;
    Object.assign(this, extra);
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const { sim, session } = getState();
  if (sim.offline || !navigator.onLine) {
    await new Promise((r) => setTimeout(r, 400));
    throw new ApiError('offline');
  }
  if (sim.server) {
    await new Promise((r) => setTimeout(r, 400));
    throw new ApiError('server');
  }
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(session ? { Authorization: `Bearer ${session.token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('offline'); // the request never reached the server
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    if (session) setState({ session: { ...getState().session, at: Date.now() } });
    return data;
  }
  if (res.status >= 500) throw new ApiError('server', data.message);
  if (res.status === 401 && data.error === 'session') {
    // The server ended the session: the app shows "Your session has ended" (AW-04).
    setState({ session: null, sessionExpired: true });
  }
  const { error, message, ...extra } = data;
  throw new ApiError(error || 'server', message, extra);
}

const q = (params) => new URLSearchParams(params).toString();

// ---------- route data ----------
export const suggestStops = (query) => request(`/stops?${q({ q: query })}`);
export const suggestedStops = (query) => request(`/stops/suggested?${q({ q: query })}`);
export const searchBuses = (query, mode) => request(`/search?${q({ q: query, mode })}`);
export const getBus = (number) => request(`/buses/${encodeURIComponent(number)}`);
export const getAnnouncements = () => request('/announcements');
export const askBot = (question) => request('/chat', { method: 'POST', body: { question } });

// ---------- accounts ----------
export async function signIn(roll, password) {
  const { token, user } = await request('/auth/signin', { method: 'POST', body: { roll, password } });
  setState({ session: { token, user, at: Date.now() }, sessionExpired: false, tickets: [] });
  return user;
}

export const createAccount = (f) => request('/auth/signup', { method: 'POST', body: f });

export function signOut() {
  request('/auth/signout', { method: 'POST' }).catch(() => {});
  setState({ session: null, tickets: [] });
}

// ---------- Friday shuttle ----------
// Same rule as the server, so the Home banner can be drawn without waiting.
export function shuttleOpen(d = new Date()) {
  return getState().sim.shuttleOpen || shuttleWindowOpen(d);
}

export const registerShuttle = ({ name, roll }) =>
  request('/shuttle', { method: 'POST', body: { name, roll, demoKeepOpen: !!getState().sim.shuttleOpen } });

// ---------- tickets ----------
// Tickets fetched from the server are also kept in the store, so the details
// screens open at once and update when the admin decides.
function cache(list) {
  const byId = new Map(getState().tickets.map((t) => [t.id, t]));
  list.forEach((t) => byId.set(t.id, t));
  setState({ tickets: [...byId.values()] });
  return list;
}

export async function pay({ day, method, mobile }) {
  const t = await request('/tickets', { method: 'POST', body: { day, method, mobile, demoDecline: !!getState().sim.payFail } });
  cache([t]);
  return t;
}

export const myTickets = async () => cache(await request('/tickets'));
export const getTicket = async (id) => cache([await request(`/tickets/${encodeURIComponent(id)}`)])[0];

// ---------- admin ----------
export const adminRequests = async () => cache(await request('/admin/tickets'));

export async function adminDecide(id, status, reason) {
  try {
    return cache([await request(`/admin/tickets/${encodeURIComponent(id)}/decision`, { method: 'POST', body: { status, reason } })])[0];
  } catch (ex) {
    if (ex.kind === 'decided' && ex.fields?.ticket) cache([ex.fields.ticket]);
    throw ex;
  }
}

// ---------- demo ----------
export const resetServerDemo = () => request('/demo/reset', { method: 'POST' });

// ---------- reports of wrong information (FR-13) ----------
export const reportProblem = ({ bus, type, comment }) => request('/reports', { method: 'POST', body: { bus, type, comment } });
export const adminReports = () => request('/admin/reports');
export const adminResolveReport = (id) => request(`/admin/reports/${id}/resolve`, { method: 'POST' });

// ---------- route management (FR-10) ----------
export const getBuses = () => request('/buses');
export const getAllStops = () => request('/stops/all');
export const adminSaveBus = (number, bus) => (number
  ? request(`/admin/buses/${encodeURIComponent(number)}`, { method: 'PUT', body: bus })
  : request('/admin/buses', { method: 'POST', body: bus }));
export const adminDeleteBus = (number) => request(`/admin/buses/${encodeURIComponent(number)}`, { method: 'DELETE' });

// ---------- announcements (FR-11) ----------
export const adminPostAnnouncement = ({ title, body }) => request('/admin/announcements', { method: 'POST', body: { title, body } });
export const adminDeleteAnnouncement = (id) => request(`/admin/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
