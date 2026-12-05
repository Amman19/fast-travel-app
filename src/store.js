// What the app keeps on the phone: the sign-in token, settings, the demo
// switches and a cache of tickets fetched from the server. Accounts, tickets,
// shuttle registrations and route data live in the server's database.
import { useSyncExternalStore } from 'react';
import { dayKey } from '../shared/rules.js';

const KEY = 'fast-travel:v2';
const listeners = new Set();

function fresh() {
  return {
    onboarded: false,
    session: null, // { token, user, at }
    sessionExpired: false,
    tickets: [], // cache of tickets from the server
    searchMode: 'stop',
    lang: 'en',
    notifications: false,
    sim: { offline: false, server: false, payFail: false },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
  } catch {
    /* corrupted storage: start again */
  }
  return fresh();
}

let state = load();

export function getState() {
  return state;
}

export function setState(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

export function resetDemo() {
  const keepOnboarded = state.onboarded;
  state = { ...fresh(), onboarded: keepOnboarded };
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore(selector = (s) => s) {
  return useSyncExternalStore(subscribe, () => selector(state));
}

export function currentUser() {
  return state.session?.user || null;
}

export { dayKey };
