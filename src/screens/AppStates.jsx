// S-01 Splash and the five app-wide states of Section 5.2 (AW-01 to AW-05).
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Icon from '../icons.jsx';
import { Button, Screen, TopBar } from '../components.jsx';
import { setState } from '../store.js';

// S-01: shown while routes and timings load, then Home (or onboarding on first use).
export function Splash({ onDone }) {
  useEffect(() => {
    const id = setTimeout(onDone, 1500);
    return () => clearTimeout(id);
  }, [onDone]);
  return (
    <div className="splash">
      <div className="logo"><Icon name="bus" size={56} /></div>
      <h1 className="h1" style={{ fontSize: 30, lineHeight: '38px' }}>FAST TRAVEL</h1>
      <p>University bus routes and timings in one place</p>
      <div className="progress" aria-hidden="true"><i /></div>
      <p role="status" style={{ fontSize: 14 }}>Loading routes and timings…</p>
    </div>
  );
}

const TIPS = [
  { icon: 'search', title: 'Find your bus in three taps', body: 'Search by the stop you are at, or by where you want to go.' },
  { icon: 'chat', title: 'Ask the chatbot', body: 'Ask “When does Bus 12 reach Peoples Colony?” and get the time straight away.' },
  { icon: 'ticket', title: 'Tickets and the Friday shuttle', body: 'Hostel students can buy a Rs 300 ticket for the 5 PM bus, and anyone can register for the Friday shuttle.' },
];

// AW-01: first use. Searching needs no sign-up, so Skip goes straight to Home.
export function Onboarding() {
  const [i, setI] = useState(0);
  const nav = useNavigate();
  const finish = () => {
    setState({ onboarded: true });
    nav('/home', { replace: true });
  };
  const tip = TIPS[i];
  return (
    <>
      <main className="content center" style={{ gap: 24, padding: 32 }}>
        <div className="empty" style={{ border: 0, background: 'transparent' }}>
          <div className="ring" style={{ width: 120, height: 120, borderRadius: 60 }}><Icon name={tip.icon} size={56} /></div>
        </div>
        <h1 className="h1">{tip.title}</h1>
        <p style={{ color: 'var(--text-2)' }}>{tip.body}</p>
        <div className="page-dots" aria-label={`Tip ${i + 1} of ${TIPS.length}`}>
          {TIPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}
        </div>
      </main>
      <div className="footer-actions">
        <Button onClick={() => (i < TIPS.length - 1 ? setI(i + 1) : finish())}>{i < TIPS.length - 1 ? 'Next' : 'Get started'}</Button>
        <Button kind="text" onClick={finish} style={{ width: '100%' }}>Skip</Button>
      </div>
    </>
  );
}

// AW-02: no internet. Try again repeats the request that failed.
export function OfflinePage({ onRetry, title = 'Search Bus', back = true }) {
  const [busy, setBusy] = useState(false);
  return (
    <Screen title={title} back={back} center>
      <div className="empty error" style={{ border: 0, background: 'transparent' }}>
        <div className="ring" style={{ width: 96, height: 96, borderRadius: 48 }}><Icon name="wifiOff" size={48} /></div>
      </div>
      <h2 className="h1">You’re offline</h2>
      <p style={{ color: 'var(--text-2)' }}>Check that Wi-Fi or mobile data is on, then try again. The screen you were on will come back.</p>
      <Button loading={busy} loadingText="Trying again…" onClick={() => { setBusy(true); setTimeout(() => { setBusy(false); onRetry(); }, 300); }}>Try again</Button>
    </Screen>
  );
}

// AW-03: server error.
export function ServerErrorPage({ onRetry, title = 'FAST TRAVEL', back = true }) {
  const nav = useNavigate();
  return (
    <Screen title={title} back={back} center>
      <div className="empty error" style={{ border: 0, background: 'transparent' }}>
        <div className="ring" style={{ width: 96, height: 96, borderRadius: 48 }}><Icon name="cloudOff" size={48} /></div>
      </div>
      <h2 className="h1">Something went wrong on our side</h2>
      <p style={{ color: 'var(--text-2)' }}>We could not load this right now. Your data is safe. Please try again in a moment.</p>
      <div className="stack" style={{ width: '100%' }}>
        <Button onClick={onRetry}>Try again</Button>
        <Button kind="secondary" onClick={() => nav('/home')}>Go to Home</Button>
      </div>
    </Screen>
  );
}

// Picks AW-02 or AW-03 for a failed request.
export function ErrorPage({ error, onRetry, title, back }) {
  if (error?.kind === 'offline') return <OfflinePage onRetry={onRetry} title={title} back={back} />;
  return <ServerErrorPage onRetry={onRetry} title={title} back={back} />;
}

// AW-04: session expired. Sign in again returns the student to where they stopped.
export function SessionExpired() {
  const nav = useNavigate();
  const loc = useLocation();
  const from = loc.state?.from || '/home';
  return (
    <>
      <TopBar title="FAST TRAVEL" />
      <main className="content center" style={{ gap: 16 }}>
        <div className="empty" style={{ border: 0, background: 'transparent' }}>
          <div className="ring" style={{ width: 96, height: 96, borderRadius: 48 }}><Icon name="lock" size={48} /></div>
        </div>
        <h2 className="h1">Your session has ended</h2>
        <p style={{ color: 'var(--text-2)' }}>You were away for a while, so we signed you out to keep your tickets safe. Sign in again to carry on.</p>
        <div className="stack" style={{ width: '100%' }}>
          <Button onClick={() => { setState({ sessionExpired: false }); nav('/signin', { replace: true, state: { from } }); }}>Sign in again</Button>
          <Button kind="secondary" onClick={() => { setState({ sessionExpired: false }); nav('/home', { replace: true }); }}>Continue as guest</Button>
        </div>
      </main>
    </>
  );
}

// AW-05: notifications permission denied.
export function PermissionDenied() {
  const nav = useNavigate();
  return (
    <>
      <TopBar title="Notifications" back />
      <main className="content center" style={{ gap: 16 }}>
        <div className="empty" style={{ border: 0, background: 'transparent' }}>
          <div className="ring" style={{ width: 96, height: 96, borderRadius: 48 }}><Icon name="bellOff" size={48} /></div>
        </div>
        <h2 className="h1">Notifications are turned off</h2>
        <p style={{ color: 'var(--text-2)' }}>We can’t tell you when the transport office confirms your ticket. You can still check its status in My Tickets.</p>
        <div className="note info" style={{ textAlign: 'left' }}>
          <Icon name="info" />
          <p className="caption">To turn them on, open your browser or phone settings, find FAST TRAVEL and allow notifications.</p>
        </div>
        <div className="stack" style={{ width: '100%' }}>
          <Button kind="secondary" onClick={() => nav('/tickets')}>Open My Tickets</Button>
          <Button kind="text" style={{ width: '100%' }} onClick={() => nav(-1)}>Not now</Button>
        </div>
      </main>
    </>
  );
}
