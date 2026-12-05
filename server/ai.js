// Chatbot answers from Claude (FR-06), used only when the server has
// Anthropic credentials (ANTHROPIC_API_KEY in the environment, never in the
// repository). Claude is given today's timetable from the database and the
// student's question. If there are no credentials, Claude is slow (FR-07 asks
// for an answer within 3 seconds), refuses or fails, the caller uses the rule
// answer from shared/transit.js instead, so the chatbot always replies.
import Anthropic from '@anthropic-ai/sdk';
import * as T from '../shared/transit.js';

const MODEL = process.env.CHAT_MODEL || 'claude-opus-5-5';
const TIMEOUT_MS = Number(process.env.CHAT_TIMEOUT_MS) || 2500; // leaves time for the reply to reach the phone
const hasCredentials = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

export const aiEnabled = hasCredentials && process.env.CHAT_AI !== '0';
const client = aiEnabled ? new Anthropic({ maxRetries: 0, timeout: TIMEOUT_MS }) : null;

// The timetable as plain text. It changes only when the admin edits a route.
function timetable(net) {
  const name = (id) => T.stopById(net, id).name;
  return net.buses.map((b) => {
    const stops = b.stops.map((id, i) => `${name(id)} (+${b.offsets[i]} min)`).join(' → ');
    const morning = b.departures.length ? b.departures.map((d) => T.fmtTime(T.toMinutes(d))).join(', ') : 'no trips today';
    const evening = b.returns?.length ? b.returns.map((d) => T.fmtTime(T.toMinutes(d))).join(', ') : 'none';
    const driver = b.driver?.name ? `${b.driver.name}, ${b.driver.phone}` : 'not listed';
    return `Bus ${b.number}\n  Stops in morning order: ${stops}\n  Morning trips leave ${name(b.stops[0])} at: ${morning}\n  Evening trips leave FAST Campus at: ${evening} (they run the stops in reverse; minutes from campus to a stop = last offset minus that stop's offset)\n  Driver: ${driver}`;
  }).join('\n') + `\nFamous places and their nearest stop: ${net.famousPlaces.map((p) => `${p.name} → ${name(p.stopId)}`).join('; ')}`;
}

const SYSTEM = `You are the FAST TRAVEL chatbot for students of FAST University, Chiniot-Faisalabad campus. You answer questions about university bus routes, stops, timings and drivers.

Rules:
- Answer only from the timetable below. Never invent a bus, stop, time or phone number. Work out arrival times by adding a stop's offset to the trip's start time.
- If the timetable cannot answer, say so in one sentence and suggest searching by stop on the Home screen.
- Keep answers to one to three short sentences of plain text, no lists or markdown. Write times like 7:45 AM.
- Hostel students can buy a Rs 300 ticket for the 5:00 PM bus on any day except Friday (Buy a Ticket on Home). The Friday shuttle needs registration before Thursday 6 PM.
- For anything unrelated to university transport, say politely that you can only help with buses.`;

// Returns the answer text, or null when the rule answer should be used.
export async function aiAnswer(net, question, { firstName, now = T.nowMinutes(), day = new Date() } = {}) {
  if (!client) return null;
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 1024,
      output_config: { effort: 'low' }, // short factual answers; keeps replies fast
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // if the model declines, the API retries on a suitable model
      system: `${SYSTEM}\n\nTimetable for today:\n${timetable(net)}`,
      messages: [{
        role: 'user',
        content: `It is ${day.toLocaleDateString('en-GB', { weekday: 'long' })}, ${T.fmtTime(now)}.${firstName ? ` The student's first name is ${firstName}.` : ''}\nQuestion: ${question}`,
      }],
    }, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.stop_reason === 'refusal') return null;
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    return text || null;
  } catch (err) {
    if (err instanceof Anthropic.APIUserAbortError || err instanceof Anthropic.APIConnectionTimeoutError) {
      console.warn(`Chatbot: Claude took longer than ${TIMEOUT_MS} ms; using the rule answer.`);
    } else if (err instanceof Anthropic.AuthenticationError) {
      console.warn('Chatbot: the Anthropic API key was refused; using the rule answer.');
    } else if (err instanceof Anthropic.APIError) {
      console.warn(`Chatbot: Claude API error ${err.status ?? ''} ${err.message}; using the rule answer.`);
    } else {
      console.warn(`Chatbot: ${err.message}; using the rule answer.`);
    }
    return null;
  }
}
