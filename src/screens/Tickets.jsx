// S-12 Friday Shuttle, S-13 Confirmation, S-14 Buy Ticket, S-15 Payment,
// S-16 Payment Result, S-17 My Tickets, S-18 Ticket Details.
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import Icon from '../icons.jsx';
import { Button, Dialog, EmptyState, Field, Loading, Screen, Segmented, Skeleton, StatusChip, Toast, fmtDay, useLoad } from '../components.jsx';
import { MOBILE_RE, NAME_RE, ROLL_RE, getTicket, myTickets, pay, registerShuttle, shuttleOpen } from '../api.js';
import { currentUser, dayKey, useStore } from '../store.js';
import { ErrorPage } from './AppStates.jsx';

// ---------- S-12 / S-13 ----------
export function Shuttle() {
  const nav = useNavigate();
  const user = currentUser();
  const [name, setName] = useState(user?.name || '');
  const [roll, setRoll] = useState(user?.roll || '');
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [top, setTop] = useState('');
  const open = shuttleOpen();

  const check = (k, v) => {
    if (k === 'name') return !v.trim() ? 'Enter your name.' : !NAME_RE.test(v.trim()) ? 'Use letters and spaces only.' : '';
    return ROLL_RE.test(v.trim()) ? '' : 'Enter your roll number like 24F-0001.';
  };
  const submit = async (e) => {
    e.preventDefault();
    const n = { name: check('name', name), roll: check('roll', roll) };
    setErrs(n);
    if (n.name || n.roll) return;
    setBusy(true);
    setTop('');
    try {
      const entry = await registerShuttle({ name, roll });
      nav('/shuttle/done', { replace: true, state: entry });
    } catch (ex) {
      if (ex.fields) setErrs(ex.fields);
      else setTop(ex.kind === 'offline' ? 'No internet. Check your connection and try again.' : ex.kind === 'closed' ? ex.message : 'We could not register you right now. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Friday Shuttle" back below={top && <Toast onClose={() => setTop('')}>{top}</Toast>}
      footer={<Button type="submit" form="shuttle-form" loading={busy} loadingText="Registering…" disabled={!open}>Register</Button>}>
      <h2 className="h1">Register for the Friday shuttle</h2>
      <div className="note info"><Icon name="info" /><p>{open ? 'Registration closes Thursday 6 PM.' : 'Registration is closed. It opens again on Saturday.'}</p></div>
      <form id="shuttle-form" className="stack-lg" onSubmit={submit} noValidate>
        <Field id="sh-name" label="Name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name && setErrs({ ...errs, name: check('name', name) })} error={errs.name} hint="As on your student card" autoComplete="name" />
        <Field id="sh-roll" label="Roll Number" value={roll} onChange={(e) => setRoll(e.target.value.toUpperCase())} onBlur={() => roll && setErrs({ ...errs, roll: check('roll', roll) })} error={errs.roll} hint="Example: 24F-0001" />
      </form>
    </Screen>
  );
}

export function ShuttleDone() {
  const nav = useNavigate();
  const { state } = useLocation();
  if (!state) return <ShuttleMissing />;
  return (
    <Screen title="Registration Confirmed" footer={<Button onClick={() => nav('/home', { replace: true })}>Back to Home</Button>}>
      <div className="empty" style={{ border: 0, background: 'transparent' }}>
        <div className="ring" style={{ background: 'var(--success-tint)', color: 'var(--success)', width: 88, height: 88, borderRadius: 44 }}><Icon name="success" size={56} /></div>
        <h2 className="h1" role="status">Registration Confirmed</h2>
        <p>You are registered for the Friday shuttle.</p>
      </div>
      <dl className="card kv">
        <div><dt>Name</dt><dd>{state.name}</dd></div>
        <div><dt>Roll number</dt><dd>{state.roll}</dd></div>
        <div><dt>Shuttle</dt><dd>Friday · FAST Campus</dd></div>
      </dl>
    </Screen>
  );
}
function ShuttleMissing() {
  const nav = useNavigate();
  useEffect(() => { nav('/home', { replace: true }); }, [nav]);
  return null;
}

// ---------- S-14 ----------
function nextSevenDays() {
  const out = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  for (let i = 1; i <= 7; i++) {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    out.push({ key: dayKey(x), friday: x.getDay() === 5, label: x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }).replace(',', '') });
  }
  return out;
}

export function BuyTicket() {
  const nav = useNavigate();
  const days = useMemo(nextSevenDays, []);
  const [day, setDay] = useState('');
  const [fri, setFri] = useState(false);
  const [err, setErr] = useState('');

  const next = () => {
    if (!day) { setErr('Choose a travel day to continue.'); return; }
    nav('/payment', { state: { day } });
  };
  return (
    <Screen title="Buy Ticket" back footer={<Button onClick={next}>Continue to payment</Button>}>
      <h2 className="h1">Travel day</h2>
      <p style={{ color: 'var(--text-2)' }}>Tickets are for the 5:00 PM departure, any day except Friday.</p>
      <div className="chips" role="group" aria-label="Travel day">
        {days.map((d) => (
          <button key={d.key} className={`day-chip ${d.friday ? 'friday' : ''}`} aria-pressed={d.friday ? fri : day === d.key} aria-disabled={d.friday || undefined}
            aria-label={d.friday ? `${d.label}, not available` : d.label}
            onClick={() => { if (d.friday) { setFri(true); setDay(''); } else { setFri(false); setDay(d.key); setErr(''); } }}>
            {d.label}
          </button>
        ))}
      </div>
      {fri && (
        <div className="note error" role="alert">
          <Icon name="error" />
          <div className="stack">
            <p>Friday is covered by the Friday shuttle. Register for the shuttle instead.</p>
            <button className="link" style={{ textAlign: 'left', color: 'var(--error-text)' }} onClick={() => nav('/shuttle')}>Go to Friday shuttle</button>
          </div>
        </div>
      )}
      {err && <div className="field-error" role="alert"><Icon name="error" size={18} />{err}</div>}
      <dl className="card kv">
        <div><dt>Departure</dt><dd>5:00 PM</dd></div>
        <div><dt>Ticket price</dt><dd>Rs 300</dd></div>
        <div><dt className="body-strong" style={{ color: 'var(--text)' }}>Total</dt><dd>Rs 300</dd></div>
      </dl>
    </Screen>
  );
}

// ---------- S-15 ----------
const METHODS = [
  { id: 'Easypaisa', sub: 'Mobile wallet', wallet: true },
  { id: 'JazzCash', sub: 'Mobile wallet', wallet: true },
  { id: 'Debit or credit card', sub: 'Visa or Mastercard', wallet: false },
];

export function Payment() {
  const nav = useNavigate();
  const { state } = useLocation();
  const user = currentUser();
  const [method, setMethod] = useState(state && 'method' in state ? state.method : 'Easypaisa');
  const [mobile, setMobile] = useState(state?.mobile ?? user?.mobile ?? '');
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const m = METHODS.find((x) => x.id === method);

  useEffect(() => { if (!state?.day) nav('/ticket', { replace: true }); }, [state, nav]);
  if (!state?.day) return null;

  const tryPay = () => {
    if (!m) { setErr('Choose a payment method.'); return; }
    if (m.wallet && !MOBILE_RE.test(mobile)) { setErr('Enter an 11-digit mobile number, e.g. 03001234567.'); return; }
    setErr('');
    setConfirm(true);
  };
  const doPay = async () => {
    setConfirm(false);
    setBusy(true);
    try {
      const ticket = await pay({ day: state.day, method: method === 'Debit or credit card' ? 'Card' : method, mobile });
      nav('/payment-result', { replace: true, state: { ok: true, ticket } });
    } catch (ex) {
      if (ex.kind === 'session') return; // the app moves to "Your session has ended"
      nav('/payment-result', { replace: true, state: { ok: false, kind: ex.kind, message: ex.message, day: state.day, method, mobile } });
    }
  };

  return (
    <Screen title="Payment" back backDisabled={busy} nav={false}
      footer={<Button loading={busy} loadingText="Contacting payment gateway…" onClick={tryPay}>Pay Rs 300</Button>}>
      <dl className="card kv">
        <div><dt>Bus ticket</dt><dd>{fmtDay(state.day, { weekday: 'short', day: 'numeric', month: 'short' })} · 5:00 PM</dd></div>
        <div><dt className="body-strong" style={{ color: 'var(--text)' }}>Total</dt><dd>Rs 300</dd></div>
      </dl>
      <h2 className="h2">Pay with</h2>
      <div className="stack" role="radiogroup" aria-label="Payment method">
        {METHODS.map((x) => (
          <button key={x.id} className={`card option ${method === x.id ? 'selected' : ''}`} role="radio" aria-checked={method === x.id} disabled={busy} onClick={() => { setMethod(x.id); setErr(''); }}>
            <span className={`radio ${method === x.id ? 'on' : ''}`} />
            <span className="grow"><span className="body-strong" style={{ display: 'block' }}>{x.id}</span><span className="caption" style={{ fontSize: 16 }}>{x.sub}</span></span>
          </button>
        ))}
      </div>
      {m?.wallet ? (
        <Field id="wallet" label="Mobile account number" inputMode="numeric" value={mobile} disabled={busy}
          onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 11))} hint="Enter the number linked to your wallet" error={err} />
      ) : m ? (
        <p className="caption">You will enter your card details on the payment gateway’s own page.</p>
      ) : err ? <div className="field-error" role="alert"><Icon name="error" size={18} />{err}</div> : null}
      {busy ? (
        <div className="note info" role="status"><span className="spinner" style={{ color: 'var(--primary)' }} /><p>Please do not close the app or press Back while the payment is processing.</p></div>
      ) : (
        <p className="caption">You confirm the payment with the gateway. This app never sees your PIN.</p>
      )}
      {confirm && (
        <Dialog title="Pay Rs 300?" actions={(<>
          <Button onClick={doPay}>Pay Rs 300</Button>
          <Button kind="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
        </>)}>
          <p>Ticket for {fmtDay(state.day, { weekday: 'long', day: 'numeric', month: 'long' })}, 5:00 PM departure, paid with {method}. The money is taken now; the transport office then confirms your ticket.</p>
        </Dialog>
      )}
    </Screen>
  );
}

// ---------- S-16 ----------
export function PaymentResult() {
  const nav = useNavigate();
  const { state } = useLocation();
  useEffect(() => { if (!state) nav('/home', { replace: true }); }, [state, nav]);
  if (!state) return null;
  if (state.ok) {
    const t = state.ticket;
    return (
      <Screen title="Payment" footer={(<>
        <Button onClick={() => nav('/tickets', { replace: true })}>View My Tickets</Button>
        <Button kind="text" style={{ width: '100%' }} onClick={() => nav('/home', { replace: true })}>Back to Home</Button>
      </>)}>
        <div className="empty" style={{ border: 0, background: 'transparent' }}>
          <div className="ring" style={{ background: 'var(--success-tint)', color: 'var(--success)', width: 88, height: 88, borderRadius: 44 }}><Icon name="success" size={56} /></div>
          <h2 className="h1" role="status">Payment received</h2>
          <p>Your ticket is waiting for admin confirmation. We will notify you when it is confirmed.</p>
        </div>
        <dl className="card kv">
          <div><dt>Ticket ID</dt><dd>{t.id}</dd></div>
          <div><dt>Travel day</dt><dd>{fmtDay(t.day)} · 5:00 PM</dd></div>
          <div><dt>Amount</dt><dd>Rs 300</dd></div>
          <div><dt>Status</dt><dd><StatusChip status="pending" /></dd></div>
        </dl>
      </Screen>
    );
  }
  const offline = state.kind === 'offline';
  return (
    <Screen title="Payment" footer={(<>
      <Button onClick={() => nav('/payment', { replace: true, state: { day: state.day, method: state.method, mobile: state.mobile } })}>Try again</Button>
      <Button kind="secondary" onClick={() => nav('/payment', { replace: true, state: { day: state.day, method: null, mobile: state.mobile } })}>Choose another method</Button>
    </>)}>
      <div className="empty" style={{ border: 0, background: 'transparent' }}>
        <div className="ring" style={{ background: 'var(--error-tint)', color: 'var(--error)', width: 88, height: 88, borderRadius: 44 }}><Icon name="cancel" size={56} /></div>
        <h2 className="h1" role="alert">Payment failed</h2>
        <p>{offline ? 'We lost the connection before the payment went through. No money was taken. Check your connection and try again.'
          : ['duplicate', 'validation', 'forbidden'].includes(state.kind) ? `${state.message} No money was taken.`
          : 'Your payment did not go through. Check your balance or try another payment method.'}</p>
      </div>
    </Screen>
  );
}

// ---------- S-17 ----------
export function MyTickets() {
  const nav = useNavigate();
  useStore((s) => s.tickets);
  const [tab, setTab] = useState('upcoming');
  const res = useLoad(myTickets, []);
  if (res.status === 'error') return <ErrorPage error={res.error} onRetry={res.reload} title="My Tickets" />;
  const today = dayKey(new Date());
  const list = (res.data || [])
    .filter((t) => (tab === 'upcoming' ? t.day >= today : t.day < today))
    .sort((a, b) => (tab === 'upcoming' ? a.day.localeCompare(b.day) : b.day.localeCompare(a.day)));
  return (
    <Screen title="My Tickets" back>
      <Segmented label="Tickets" value={tab} onChange={setTab} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} />
      {res.status === 'loading' && (<><Loading text="Loading your tickets…" /><Skeleton n={3} h={100} /></>)}
      {res.status === 'ready' && list.length === 0 && (
        <EmptyState icon="ticket" title="No tickets yet" actions={<Button onClick={() => nav('/ticket')}>Buy a ticket</Button>}>Buy a ticket for any day except Friday.</EmptyState>
      )}
      {res.status === 'ready' && list.map((t) => (
        <button key={t.id} className="card" onClick={() => nav(`/tickets/${t.id}`)}>
          <span className="grow stack">
            <span className="body-strong" style={{ fontSize: 18 }}>{fmtDay(t.day)}</span>
            <span style={{ color: 'var(--text-2)' }}>5:00 PM departure · Rs 300</span>
            <StatusChip status={t.status} />
          </span>
          <Icon name="chevron" className="chev" />
        </button>
      ))}
    </Screen>
  );
}

// ---------- S-18 ----------
export function TicketDetails() {
  const nav = useNavigate();
  const { id } = useParams();
  const t = useStore((s) => s.tickets.find((x) => x.id === id));
  const [loadErr, setLoadErr] = useState(null);
  // Show the saved copy at once, then refresh it from the server.
  useEffect(() => { setLoadErr(null); getTicket(id).catch(setLoadErr); }, [id]);
  const [qr, setQr] = useState('');
  useEffect(() => {
    if (t?.status === 'confirmed') QRCode.toDataURL(`FASTTRAVEL|${t.id}|${t.roll}|${t.day}`, { margin: 1, width: 200, color: { dark: '#14213D' } }).then(setQr);
  }, [t?.id, t?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t && !loadErr) return <Screen title="Ticket Details" back><Loading text="Loading your ticket…" /><Skeleton n={2} h={120} /></Screen>;
  if (!t && loadErr.kind === 'not_found') return <Screen title="Ticket" back><EmptyState icon="ticket" title="Ticket not found">This ticket is not on your account.</EmptyState></Screen>;
  if (!t) return <ErrorPage error={loadErr} onRetry={() => { setLoadErr(null); getTicket(id).catch(setLoadErr); }} title="Ticket Details" />;
  return (
    <Screen title="Ticket Details" back footer={t.status === 'rejected' && <Button onClick={() => nav('/ticket')}>Buy a new ticket</Button>}>
      <StatusChip status={t.status} />
      {t.status === 'pending' && <div className="note info"><Icon name="clock" /><p>The admin is checking your payment. We will notify you when your ticket is confirmed. Your QR code appears after confirmation.</p></div>}
      {t.status === 'confirmed' && (
        <div className="stack" style={{ alignItems: 'center' }}>
          {qr ? <img className="qr" src={qr} width="200" height="200" alt={`QR code for ticket ${t.id}`} /> : <div className="skeleton" style={{ width: 200, height: 200 }} />}
          <p className="body-strong">{t.id}</p>
          <p style={{ color: 'var(--text-2)' }}>Show this QR code when you board.</p>
        </div>
      )}
      {t.status === 'rejected' && <div className="note error" role="alert"><Icon name="error" /><p>Reason from admin: {t.reason}</p></div>}
      <dl className="card kv">
        <div><dt>Ticket ID</dt><dd>{t.id}</dd></div>
        <div><dt>Travel day</dt><dd>{fmtDay(t.day)}</dd></div>
        <div><dt>Departure</dt><dd>{t.departure}</dd></div>
        <div><dt>Amount</dt><dd>Rs {t.amount}</dd></div>
        <div><dt>Payment method</dt><dd>{t.method}</dd></div>
      </dl>
    </Screen>
  );
}
