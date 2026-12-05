// FR-07 check: asks the running server's chatbot a fixed set of questions
// about the seed timetable and reports how many answers are correct and how
// long each took. Run `npm run server` first (on fresh seed data), then:
//   npm run check:chat            (or API=https://your-server npm run check:chat)
// Each answer is correct when it contains one of the accepted facts.
const API = (process.env.API || 'http://localhost:3001').replace(/\/$/, '') + '/api';
const LIMIT_MS = 3000;

const CASES = [
  ['When does Bus 12 reach Madina Town?', ['7:21 AM', '7:51 AM', '8:21 AM', '8:51 AM']],
  ['Which bus goes to Jhang Road?', ['Bus 18']],
  ['Which buses stop at Canal Road?', ['Bus 7 and Bus 12', 'Bus 12 and Bus 7']],
  ['When is the evening bus from campus to Madina Town on Bus 12?', ['4:59 PM', '5:59 PM']],
  ['What time does Bus 21 leave campus in the evening?', ['4:30 PM']],
  ['Who drives Bus 7?', ['Tariq Mehmood']],
  ['What is the driver’s number for Bus 12?', ['0301 1110012', '03011110012']],
  ['How many stops does Bus 21 have?', ['5 stops', 'five stops']],
  ['How long does Bus 18 take to reach campus?', ['30 minutes']],
  ['Does Bus 12 stop at Jhang Road?', ['does not', 'doesn’t', "doesn't"]],
  ['When is the last morning trip of Bus 12 at Peoples Colony?', ['8:45 AM']],
  ['Does Bus 4 run today?', ['no trips', 'not running', 'no timings']],
  ['How much does a hostel ticket cost?', ['300']],
  ['When does Friday shuttle registration close?', ['Thursday']],
];

let correct = 0;
let slowest = 0;
let source = '';
const rows = [];
for (const [question, accepted] of CASES) {
  const t0 = Date.now();
  let text = '';
  try {
    const res = await fetch(`${API}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) });
    const data = await res.json();
    text = data.text || data.message || '';
    source ||= data.source;
  } catch (err) {
    text = `(no answer: ${err.message})`;
  }
  const ms = Date.now() - t0;
  const ok = accepted.some((a) => text.toLowerCase().includes(a.toLowerCase()));
  correct += ok;
  slowest = Math.max(slowest, ms);
  rows.push({ ok: ok ? 'yes' : 'NO', ms, question, answer: text.length > 90 ? `${text.slice(0, 87)}…` : text });
}

console.table(rows);
const accuracy = Math.round((correct / CASES.length) * 100);
console.log(`Answered by: ${source || 'unknown'}`);
console.log(`Correct: ${correct} of ${CASES.length} (${accuracy}%). Slowest: ${slowest} ms (limit ${LIMIT_MS} ms).`);
process.exitCode = correct === CASES.length && slowest <= LIMIT_MS ? 0 : 1;
