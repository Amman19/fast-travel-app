// S-05 Bus Route Details, S-06 Route Map, S-07 Stop-by-Stop Route List.
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../icons.jsx';
import { Button, EmptyState, Loading, Screen, Segmented, Skeleton, Toast, useLoad } from '../components.jsx';
import { fmtTime, getBus, nextAtStop, nextReturnAtStop, reportProblem, toMinutes } from '../api.js';
import { ErrorPage } from './AppStates.jsx';

function useBus() {
  const { number } = useParams();
  const [params] = useSearchParams();
  const res = useLoad(() => getBus(number), [number]);
  const stopId = params.get('stop') || '';
  return { number, stopId, res, qs: stopId ? `?stop=${encodeURIComponent(stopId)}` : '' };
}

function LoadError({ res, title, text }) {
  const nav = useNavigate();
  if (res.error.kind === 'server') return <ErrorPage error={res.error} onRetry={res.reload} title={title} />;
  return (
    <Screen title={title} back>
      <EmptyState error icon="wifiOff" title={text} actions={(<>
        <Button onClick={res.reload}>Try again</Button>
        {title === 'Route Map' && <Button kind="secondary" onClick={() => nav(-1)}>Go back</Button>}
      </>)}>
        {title === 'Route Map' ? 'The map could not be loaded. You can still see every stop on the Stop List.' : 'Check your connection and try again.'}
      </EmptyState>
    </Screen>
  );
}

export function BusDetails() {
  const nav = useNavigate();
  const { number, res, qs } = useBus();
  if (res.status === 'error') return <LoadError res={res} title="Bus Route Details" text="Couldn’t load bus details" />;
  const b = res.data;
  const loading = res.status === 'loading';
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  return (
    <Screen title="Bus Route Details" back footer={(<>
      <Button disabled={loading} onClick={() => nav(`/bus/${number}/map${qs}`)}>View Route</Button>
      <Button kind="secondary" disabled={loading} onClick={() => nav(`/bus/${number}/stops${qs}`)}>Stop List</Button>
    </>)}>
      {loading ? (<><Loading text="Loading bus details…" /><Skeleton n={2} h={96} /></>) : (
        <>
          <div className="card" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <span className="badge amber">{b.number}</span>
            <div>
              <div className="h1">Bus {b.number}</div>
              <div style={{ color: 'var(--text-2)' }}>{b.from} → {b.to}</div>
            </div>
          </div>
          <h2 className="h2">Timings today</h2>
          {b.departures.length === 0 && !b.returns?.length ? (
            <EmptyState icon="clock" title="No timings available today">Bus {b.number} has no trips today. The route and stops are still shown.</EmptyState>
          ) : (
            <>
              <Trips title={`Morning · leaves ${b.from}`} times={b.departures} now={now} none="No morning trips today" />
              <Trips title={`Evening · leaves ${b.to}`} times={b.returns || []} now={now} none="No evening trips today" />
            </>
          )}
          <h2 className="h2">Stops</h2>
          <p>{b.stopsFull.map((s) => s.name).join(', ')}</p>
          <p className="caption">{b.stopsFull.length} stops · about {b.minutes} min</p>
          {b.driver?.name && (
            <>
              <h2 className="h2">Driver</h2>
              <div className="card driver">
                <span className="ring" aria-hidden="true"><Icon name="person" /></span>
                <span className="grow">
                  <span className="body-strong" style={{ display: 'block' }}>{b.driver.name}</span>
                  <span style={{ color: 'var(--text-2)' }}>{b.driver.phone.replace(/^(\d{4})(\d{7})$/, '$1 $2')}</span>
                </span>
                <a className="btn secondary small" href={`tel:${b.driver.phone}`} aria-label={`Call ${b.driver.name}`}><Icon name="phone" size={20} />Call</a>
              </div>
            </>
          )}
          <button className="link" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={() => nav(`/bus/${number}/report`)}>
            <Icon name="flag" size={20} />Report a problem with this bus
          </button>
        </>
      )}
    </Screen>
  );
}

// One row of trip times on S-05; trips that have left are struck through.
function Trips({ title, times, now, none }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      <h3 className="body-strong" style={{ margin: 0 }}>{title}</h3>
      {times.length === 0 ? <p className="caption">{none}</p> : (
        <div className="chips">
          {times.map((d) => {
            const past = toMinutes(d) < now;
            return <span key={d} className={`chip ${past ? 'past' : ''}`}>{fmtTime(toMinutes(d))}{past && <span className="sr-only"> (departed)</span>}</span>;
          })}
        </div>
      )}
    </div>
  );
}

export function RouteMap() {
  const nav = useNavigate();
  const { number, stopId, res, qs } = useBus();
  if (res.status === 'error') return <LoadError res={res} title="Route Map" text="Map could not be loaded" />;
  const b = res.data;
  const current = b && (b.stops.includes(stopId) ? stopId : b.stops[0]);
  return (
    <Screen title="Route Map" back footer={<Button kind="secondary" onClick={() => nav(`/bus/${number}/stops${qs}`, { replace: true })}>Stop List</Button>}>
      {res.status === 'loading' ? (<><Loading text="Loading map…" /><div className="skeleton" style={{ height: 300 }} /></>) : (
        <>
          <div className="map">
            <svg viewBox="0 0 340 340" width="100%" role="img" aria-label={`Map of Bus ${b.number} from ${b.from} to ${b.to}`}>
              <g stroke="#fff" strokeWidth="14" fill="none">
                <path d="M0 80 L340 60" /><path d="M0 230 L340 120" /><path d="M90 0 L120 340" /><path d="M230 0 L250 340" />
              </g>
              <polyline points={b.stopsFull.map((s) => `${s.x + 10},${s.y + 10}`).join(' ')} fill="none" stroke="var(--primary)" strokeWidth="6" strokeLinejoin="round" />
              {b.stopsFull.map((s, i) => {
                const isCur = s.id === current;
                const end = i === 0 || i === b.stopsFull.length - 1;
                return (
                  <g key={s.id}>
                    <circle cx={s.x + 10} cy={s.y + 10} r={isCur ? 11 : end ? 9 : 7} fill={isCur ? 'var(--amber)' : '#fff'} stroke={isCur ? 'var(--text)' : 'var(--primary)'} strokeWidth="3" />
                    {(end || isCur) && (
                      <g transform={`translate(${Math.min(Math.max(s.x - 40, 4), 230)}, ${s.y + (s.y > 280 || s.y < 120 ? -34 : 24)})`}>
                        <rect width="106" height="24" rx="6" fill="#fff" stroke="var(--line)" />
                        <text x="53" y="16" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text)">{s.name}</text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="card legend" aria-label="Map legend">
            <span><svg width="28" height="8" aria-hidden="true"><rect width="28" height="6" y="1" rx="3" fill="var(--primary)" /></svg>Route</span>
            <span><svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="var(--amber)" stroke="var(--text)" strokeWidth="2" /></svg>Current stop</span>
            <span><svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="6" fill="#fff" stroke="var(--primary)" strokeWidth="3" /></svg>Stop</span>
          </div>
          <button className="card" onClick={() => nav(-1)}>
            <span className="badge">{b.number}</span>
            <span className="grow">
              <span className="body-strong" style={{ display: 'block', fontSize: 18 }}>Bus {b.number}</span>
              <span style={{ color: 'var(--text-2)' }}>{b.from} → {b.to}</span>
            </span>
            <Icon name="chevron" className="chev" />
          </button>
        </>
      )}
    </Screen>
  );
}

export function StopList() {
  const nav = useNavigate();
  const { number, stopId, res, qs } = useBus();
  const [trip, setTrip] = useState(() => (new Date().getHours() >= 12 ? 'evening' : 'morning'));
  if (res.status === 'error') return <LoadError res={res} title="Stop List" text="Couldn’t load the stop list" />;
  const b = res.data;
  const loading = res.status === 'loading';
  const evening = trip === 'evening';
  let current = null;
  let times = [];
  let order = [];
  if (b) {
    current = b.stops.includes(stopId) ? stopId : evening ? b.stops[b.stops.length - 1] : b.stops[0];
    order = b.stopsFull.map((s, i) => ({ s, o: b.offsets[i] }));
    const last = b.offsets[b.offsets.length - 1];
    if (evening) order = order.reverse().map(({ s, o }) => ({ s, o: last - o })); // evening trips run the stops backwards
    const n = evening ? nextReturnAtStop(b, current) : nextAtStop(b, current);
    if (n) {
      const start = n.mins - order.find((x) => x.s.id === current).o;
      times = order.map(({ o }) => fmtTime(start + o));
    }
  }
  return (
    <Screen title="Stop List" back footer={<Button disabled={loading} onClick={() => nav(`/bus/${number}/map${qs}`, { replace: true })}>Route Map</Button>}>
      {loading ? (<><Loading text="Loading stops…" /><Skeleton n={5} h={40} /></>) : (
        <>
          <div>
            <h2 className="h1">Bus {b.number}</h2>
            <p style={{ color: 'var(--text-2)' }}>{evening ? `${b.to} → ${b.from}` : `${b.from} → ${b.to}`}{times.length ? '' : ` · no ${trip} trips`}</p>
          </div>
          <Segmented label="Trip" value={trip} onChange={setTrip}
            options={[{ value: 'morning', label: 'Morning' }, { value: 'evening', label: 'Evening' }]} />
          <ol className="timeline">
            {order.map(({ s }, i) => {
              const isCur = s.id === current && times.length > 0;
              const end = i === 0 || i === order.length - 1;
              return (
                <li key={s.id}>
                  <span className={`dot ${isCur ? 'current' : end ? 'end' : ''}`} aria-hidden="true" />
                  <span>
                    <span className={end || isCur ? 'body-strong' : ''}>{s.name}</span>
                    {isCur && <span className="caption" style={{ display: 'block', color: 'var(--pending-text)', fontWeight: 600 }}>Next bus here</span>}
                  </span>
                  <span className="body-strong" style={{ color: 'var(--text-2)' }}>{times[i] || '–'}</span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Screen>
  );
}

// S-23 Report a Problem (FR-13, UC-06). Signing in is not needed; a signed-in
// student's roll number is sent with the report so the office can follow up.
const REPORT_TYPES = [
  { id: 'timing', label: 'Wrong timing', sub: 'The bus came at a different time' },
  { id: 'stop', label: 'Wrong stop', sub: 'A stop is missing, wrong or in the wrong order' },
  { id: 'driver', label: 'Wrong driver details', sub: 'The name or number is not right' },
  { id: 'other', label: 'Something else', sub: 'Tell us in the box below' },
];

export function ReportProblem() {
  const nav = useNavigate();
  const { number } = useParams();
  const [type, setType] = useState('');
  const [comment, setComment] = useState('');
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [top, setTop] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async () => {
    const e = {};
    if (!type) e.type = 'Choose what is wrong.';
    if (type === 'other' && !comment.trim()) e.comment = 'Tell us what is wrong.';
    if (comment.trim().length > 300) e.comment = 'Keep it under 300 characters.';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setTop('');
    try {
      await reportProblem({ bus: number, type, comment: comment.trim() });
      setSent(true);
    } catch (ex) {
      if (ex.fields) setErrs(ex.fields);
      else setTop(ex.kind === 'offline' ? 'No internet. Your report was not sent. Check your connection and try again.' : 'We could not send your report right now. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Screen title="Report a Problem" footer={<Button onClick={() => nav(-1)}>Back to Bus {number}</Button>}>
        <div className="empty" style={{ border: 0, background: 'transparent' }}>
          <div className="ring" style={{ background: 'var(--success-tint)', color: 'var(--success)', width: 88, height: 88, borderRadius: 44 }}><Icon name="success" size={56} /></div>
          <h2 className="h1" role="status">Thank you</h2>
          <p>The transport office will check your report about Bus {number} and correct the information.</p>
        </div>
      </Screen>
    );
  }
  return (
    <Screen title="Report a Problem" back below={top && <Toast onClose={() => setTop('')}>{top}</Toast>}
      footer={<Button loading={busy} loadingText="Sending…" onClick={submit}>Send report</Button>}>
      <h2 className="h1">What is wrong with Bus {number}?</h2>
      <div className="stack" role="radiogroup" aria-label="What is wrong" aria-invalid={!!errs.type}>
        {REPORT_TYPES.map((t) => (
          <button key={t.id} className={`card option ${type === t.id ? 'selected' : ''}`} role="radio" aria-checked={type === t.id} disabled={busy}
            onClick={() => { setType(t.id); setErrs({ ...errs, type: '' }); }}>
            <span className={`radio ${type === t.id ? 'on' : ''}`} />
            <span className="grow"><span className="body-strong" style={{ display: 'block' }}>{t.label}</span><span className="caption">{t.sub}</span></span>
          </button>
        ))}
      </div>
      {errs.type && <div className="field-error" role="alert"><Icon name="error" size={18} />{errs.type}</div>}
      <div className="field">
        <label htmlFor="rp-comment">Details {type !== 'other' && <span className="caption">(optional)</span>}</label>
        <div className={`input-wrap ${errs.comment ? 'error' : ''}`}>
          <textarea id="rp-comment" value={comment} maxLength={320} disabled={busy} aria-invalid={!!errs.comment} aria-describedby="rp-comment-hint"
            placeholder="e.g. The 7:15 AM bus reached Peoples Colony at 7:25 AM." onChange={(e) => { setComment(e.target.value); setErrs({ ...errs, comment: '' }); }} />
        </div>
        {errs.comment ? <div className="field-error" id="rp-comment-hint" role="alert"><Icon name="error" size={18} />{errs.comment}</div>
          : <p className="caption" id="rp-comment-hint">{comment.trim().length}/300 characters</p>}
      </div>
    </Screen>
  );
}
