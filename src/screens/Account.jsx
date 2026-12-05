// S-11 Profile and Settings (with its Settings, Notifications and Language pages),
// S-21 Sign In, S-22 Create Account.
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../icons.jsx';
import { Button, Dialog, Field, Screen, Toast } from '../components.jsx';
import { DECLINED_TEST_NUMBER, MOBILE_RE, NAME_RE, ROLL_RE, createAccount, resetServerDemo, signIn, signOut } from '../api.js';
import { currentUser, resetDemo, setState, useStore } from '../store.js';
import { useT } from '../i18n.js';

function Row({ to, onClick, title, sub }) {
  const inner = (
    <>
      <span className="grow">
        <span className="body-strong" style={{ display: 'block', fontSize: 18 }}>{title}</span>
        {sub && <span style={{ color: 'var(--text-2)' }}>{sub}</span>}
      </span>
      <Icon name="chevron" className="chev" />
    </>
  );
  return to ? <Link to={to} className="card">{inner}</Link> : <button className="card" onClick={onClick}>{inner}</button>;
}

export function Profile() {
  const t = useT();
  const s = useStore();
  const user = currentUser();
  const initials = user?.name.split(' ').map((w) => w[0]).slice(0, 2).join('');
  return (
    <Screen title={t('Profile')}>
      {user ? (
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span className="avatar" aria-hidden="true">{initials}</span>
          <div>
            <div className="h1">{user.name}</div>
            <div style={{ color: 'var(--text-2)' }}>
              {t('Roll number')} {user.roll}{user.role === 'student' ? ` · ${t(user.hostel ? 'Hostel resident' : 'Day scholar')}` : ''}
            </div>
          </div>
        </div>
      ) : (
        <div className="card stack">
          <p>{t('Sign in to buy tickets and register for the Friday shuttle.')}</p>
          <Link to="/signin" className="btn primary" style={{ textDecoration: 'none' }}>{t('Sign in')}</Link>
        </div>
      )}
      {user?.role === 'admin' && (<>
        <Row to="/admin" title="Ticket requests" sub="Confirm or reject ticket payments" />
        <Row to="/admin/routes" title="Manage routes" sub="Add, edit or delete bus routes and timings" />
        <Row to="/admin/reports" title="Problem reports" sub="Wrong timings and stops reported by students" />
        <Row to="/admin/announcements" title="Post announcements" sub="Tell every student about changes; shown on Home" />
      </>)}
      {user?.role === 'student' && user.hostel && <Row to="/tickets" title={t('My Tickets')} />}
      <Row to="/settings" title={t('Settings')} />
      <Row to="/notifications" title={t('Notifications')} sub={s.notifications ? 'Ticket alerts on' : 'Ticket alerts off'} />
      <Row to="/language" title={t('Language')} sub={s.lang === 'ur' ? 'اردو' : 'English'} />
      {user && <Button kind="secondary" onClick={signOut}>{t('Sign out')}</Button>}
    </Screen>
  );
}

function Switch({ label, sub, checked, onChange }) {
  const id = 'sw-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div className="grow" id={id}>
        <div className="body-strong">{label}</div>
        {sub && <p className="caption">{sub}</p>}
      </div>
      <button className="switch" role="switch" aria-checked={checked} aria-labelledby={id} onClick={() => onChange(!checked)} />
    </div>
  );
}

// Settings. The "Demo" switches let a reviewer show the error states without
// unplugging the network; they are listed in the README.
export function Settings() {
  const s = useStore();
  const nav = useNavigate();
  const [done, setDone] = useState(null); // { kind, text }
  const sim = (k) => (v) => setState((st) => ({ sim: { ...st.sim, [k]: v } }));
  return (
    <Screen title="Settings" back below={done && <Toast kind={done.kind} onClose={() => setDone(null)} timeout={done.kind === 'success' ? 2500 : undefined}>{done.text}</Toast>}>
      <h2 className="h2">Demo switches</h2>
      <p className="caption">These switches stop requests before they reach the server, so every error state can be shown in a demo.</p>
      <Switch label="Simulate no internet" sub="Screens show the offline state" checked={s.sim.offline} onChange={sim('offline')} />
      <Switch label="Simulate server error" sub="Screens show “Something went wrong on our side”" checked={s.sim.server} onChange={sim('server')} />
      <Switch label="Decline every payment" sub={`The wallet number ${DECLINED_TEST_NUMBER} is always declined too`} checked={s.sim.payFail} onChange={sim('payFail')} />
      <Switch label="Keep shuttle registration open" sub="Registration normally closes Thursday 6 PM until Saturday" checked={!!s.sim.shuttleOpen} onChange={sim('shuttleOpen')} />
      <Switch label="Hide announcements" sub="Shows the empty Announcements screen" checked={!!s.sim.noAnnouncements} onChange={sim('noAnnouncements')} />
      <Button kind="secondary" disabled={!s.session} onClick={() => { setState({ session: null, sessionExpired: true }); nav('/session-expired'); }}>End my session now</Button>
      <Button kind="secondary" onClick={() => { setState({ onboarded: false }); nav('/'); }}>Show first-use screens again</Button>
      <Button kind="text" style={{ width: '100%' }} onClick={async () => {
        try { await resetServerDemo(); resetDemo(); setDone({ kind: 'success', text: 'Demo data reset. Sign in again.' }); }
        catch { setDone({ kind: 'error', text: 'Could not reach the server. Turn off the demo switches and try again.' }); }
      }}>Reset demo data</Button>
    </Screen>
  );
}

export function Language() {
  const lang = useStore((s) => s.lang);
  const opt = (v, label, sub) => (
    <button className={`card option ${lang === v ? 'selected' : ''}`} role="radio" aria-checked={lang === v} onClick={() => setState({ lang: v })}>
      <span className={`radio ${lang === v ? 'on' : ''}`} />
      <span className="grow"><span className="body-strong" style={{ display: 'block' }}>{label}</span><span className="caption">{sub}</span></span>
    </button>
  );
  return (
    <Screen title="Language" back>
      <div className="stack" role="radiogroup" aria-label="App language">
        {opt('en', 'English', 'All screens')}
        {opt('ur', 'اردو (Urdu)', 'Navigation, Home and Profile')}
      </div>
      <p className="caption">Your choice is remembered on this phone.</p>
    </Screen>
  );
}

export function Notifications() {
  const on = useStore((s) => s.notifications);
  const nav = useNavigate();
  const toggle = async (v) => {
    if (!v) return setState({ notifications: false });
    if (!('Notification' in window)) return nav('/notifications/denied');
    const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (p === 'granted') setState({ notifications: true });
    else nav('/notifications/denied');
  };
  return (
    <Screen title="Notifications" back>
      <Switch label="Ticket alerts" sub="Tell me when the transport office confirms or rejects my ticket" checked={on} onChange={toggle} />
    </Screen>
  );
}

export function SignIn() {
  const nav = useNavigate();
  const loc = useLocation();
  const [roll, setRoll] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [forgot, setForgot] = useState(false);
  const created = loc.state?.created;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!roll.trim() || !pw) return setErr('Enter your roll number and password.');
    setBusy(true);
    try {
      await signIn(roll, pw);
      nav(loc.state?.from || '/home', { replace: true });
    } catch (ex) {
      setErr(ex.kind === 'auth' ? 'Roll number or password is not correct. Check and try again.' : ex.kind === 'offline' ? 'No internet. Check your connection and try again.' : 'We could not sign you in right now. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Sign In" back nav={false} below={created && <Toast kind="success">Account created. Sign in with your roll number.</Toast>}>
      <h2 className="h1">Welcome back</h2>
      <p style={{ color: 'var(--text-2)' }}>Sign in to buy tickets and register for the Friday shuttle. Searching for buses needs no sign-in.</p>
      <form className="stack-lg" onSubmit={submit} noValidate>
        <Field id="roll" label="Roll number" value={roll} onChange={(e) => setRoll(e.target.value.toUpperCase())} hint="Example: 24F-0001" autoComplete="username" error={err && ' '} />
        <Field id="pw" label="Password" type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password"
          hint="At least 8 characters" error={err}
          right={<button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><Icon name={show ? 'eyeOff' : 'eye'} /></button>} />
        <Button type="submit" loading={busy} loadingText="Signing in…">Sign in</Button>
      </form>
      <Button kind="text" style={{ width: '100%' }} onClick={() => setForgot(true)}>Forgot password?</Button>
      <Button kind="secondary" onClick={() => nav('/create-account', { state: loc.state })}>Create account</Button>
      {forgot && (
        <Dialog title="Reset your password" actions={<Button onClick={() => setForgot(false)}>OK</Button>}>
          <p>Password reset by SMS is not built yet. Visit the transport office with your student card and they will reset it for you.</p>
        </Dialog>
      )}
    </Screen>
  );
}

export function CreateAccount() {
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ name: '', roll: '', mobile: '', password: '' });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [top, setTop] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: k === 'roll' ? e.target.value.toUpperCase() : e.target.value });

  const validate = () => {
    const e = {};
    if (!f.name.trim()) e.name = 'Enter your full name.';
    else if (!NAME_RE.test(f.name.trim())) e.name = 'Use letters and spaces only.';
    if (!ROLL_RE.test(f.roll.trim())) e.roll = 'Enter your roll number like 24F-0001.';
    if (!MOBILE_RE.test(f.mobile)) e.mobile = 'Enter an 11-digit mobile number, for example 03001234567.';
    if (f.password.length < 8) e.password = 'Use at least 8 characters.';
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setTop('');
    const e = validate();
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await createAccount(f);
      nav('/signin', { replace: true, state: { ...loc.state, created: true } });
    } catch (ex) {
      if (ex.fields) setErrs(ex.fields);
      else setTop(ex.kind === 'offline' ? 'No internet. Check your connection and try again.' : 'We could not create your account right now. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Create Account" back nav={false} below={top && <Toast onClose={() => setTop('')}>{top}</Toast>}>
      <form className="stack-lg" onSubmit={submit} noValidate>
        <Field id="name" label="Full name" value={f.name} onChange={set('name')} hint="As on your student card" error={errs.name} autoComplete="name" />
        <Field id="roll" label="Roll number" value={f.roll} onChange={set('roll')} hint="Example: 24F-0001" error={errs.roll} />
        <Field id="mobile" label="Mobile number" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value.replace(/\D/g, '').slice(0, 11) })} inputMode="numeric" hint="11 digits, for ticket alerts" error={errs.mobile} autoComplete="tel" />
        <Field id="password" label="Password" type="password" value={f.password} onChange={set('password')} hint="At least 8 characters" error={errs.password} autoComplete="new-password" />
        <Button type="submit" loading={busy} loadingText="Creating account…">Create account</Button>
      </form>
      <Button kind="text" style={{ width: '100%' }} onClick={() => nav('/signin', { replace: true, state: loc.state })}>Already have an account? Sign in</Button>
    </Screen>
  );
}
