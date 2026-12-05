// Rules used by both the app (to show errors as the student types) and the
// server (which has the final say). Keeping them in one file means the two can
// never disagree.
export const ROLL_RE = /^\d{2}[A-Z]-\d{4}$/;
export const MOBILE_RE = /^03\d{9}$/;
export const NAME_RE = /^[A-Za-z][A-Za-z .'-]*$/;

export const TICKET_PRICE = 300;
export const TICKET_DEPARTURE = '5:00 PM';
export const SESSION_MINUTES = 30;

// Test rule for the simulated payment gateway: this wallet number is always
// declined, so the "Payment failed" path can be shown in a demo.
export const DECLINED_TEST_NUMBER = '03000000000';

export const PAYMENT_METHODS = { JazzCash: 'JC-', Easypaisa: 'EP-', Card: 'CD-' };

export function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// The next seven days starting tomorrow (Fridays included, so the screen can
// show Friday as disabled).
export function ticketDays(from = new Date()) {
  const out = [];
  const d = new Date(from);
  d.setHours(12, 0, 0, 0);
  for (let i = 0; i < 7; i++) {
    d.setDate(d.getDate() + 1);
    out.push(dayKey(d));
  }
  return out;
}

export function isFriday(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 5;
}

// Friday shuttle registration is open from Saturday until Thursday 6 PM.
export function shuttleWindowOpen(d = new Date()) {
  const day = d.getDay();
  if (day === 5) return false;
  if (day === 4 && d.getHours() >= 18) return false;
  return true;
}

// The Friday a registration made now is for.
export function shuttleFriday(d = new Date()) {
  const f = new Date(d);
  f.setHours(12, 0, 0, 0);
  f.setDate(f.getDate() + ((5 - f.getDay() + 7) % 7 || 7));
  return dayKey(f);
}
