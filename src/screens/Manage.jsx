// Admin screens added in Phase 4 for the Phase 1 requirements:
// S-24 Manage Routes and S-25 Edit Route (FR-10, UC-04), S-26 Problem Reports (FR-13, UC-06),
// S-27 Post Announcements (FR-11, UC-05).
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Icon from '../icons.jsx';
import { Button, Dialog, EmptyState, Field, fmtDay, Loading, Screen, Segmented, Skeleton, Toast, useLoad } from '../components.jsx';
import { adminDeleteAnnouncement, adminPostAnnouncement, getAnnouncements, fmtTime, toMinutes, adminDeleteBus, adminReports, adminResolveReport, adminSaveBus, getAllStops, getBuses, getBus } from '../api.js';
import { ErrorPage } from './AppStates.jsx';

const offlineText = (ex, what) => (ex.kind === 'offline' ? `Couldn’t ${what}. Check your connection and try again.` : `Couldn’t ${what}. Please try again in a moment.`);

// ---------- S-24 Manage Routes ----------
export function ManageRoutes() {
  const nav = useNavigate();
  const { state } = useLocation();
  const [toast, setToast] = useState(state?.toast || '');
  const res = useLoad(getBuses, []);
  if (res.status === 'error' && res.error.kind === 'server') return <ErrorPage error={res.error} onRetry={res.reload} title="Manage Routes" />;
  return (
    <Screen title="Manage Routes" back below={toast && <Toast kind="success" onClose={() => setToast('')} timeout={3000}>{toast}</Toast>}
      footer={<Button onClick={() => nav('/admin/routes/new')}><Icon name="add" />Add a route</Button>}>
      <span className="tag">Admin portal</span>
      <p style={{ color: 'var(--text-2)' }}>Changes appear for students straight away in search, the map, the stop list and the chatbot.</p>
      {res.status === 'loading' && (<><Loading text="Loading routes…" /><Skeleton n={4} h={88} /></>)}
      {res.status === 'error' && (
        <EmptyState error icon="wifiOff" title="Couldn’t load routes" actions={<Button onClick={res.reload}>Try again</Button>}>Check your connection and try again.</EmptyState>
      )}
      {res.status === 'ready' && res.data.length === 0 && (
        <EmptyState icon="bus" title="No routes yet" actions={<Button onClick={() => nav('/admin/routes/new')}>Add a route</Button>}>Add the first bus route.</EmptyState>
      )}
      {res.status === 'ready' && res.data.map((b) => (
        <button key={b.number} className="card" onClick={() => nav(`/admin/routes/${b.number}`)}>
          <span className="badge">{b.number}</span>
          <span className="grow">
            <span className="body-strong" style={{ display: 'block', fontSize: 18 }}>{b.from} → {b.to}</span>
            <span className="caption" style={{ display: 'block' }}>{b.stopsFull.length} stops · {b.departures.length || 'no'} morning · {b.returns?.length || 'no'} evening {b.departures.length + (b.returns?.length || 0) === 1 ? 'trip' : 'trips'}</span>
            <span className="caption">Driver: {b.driver?.name || 'not set'}</span>
          </span>
          <Icon name="edit" className="chev" />
        </button>
      ))}
    </Screen>
  );
}

// ---------- S-25 Add or Edit Route ----------
export function EditRoute() {
  const nav = useNavigate();
  const { number } = useParams();
  const isNew = !number;
  const stopsRes = useLoad(getAllStops, []);
  const [form, setForm] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const [time, setTime] = useState({ departures: '', returns: '' });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = () => {
    setLoadErr(null);
    if (isNew) { setForm({ number: '', driverName: '', driverPhone: '', rows: [{ stop: '', min: 0 }, { stop: 'fast-campus', min: 20 }], departures: [], returns: [] }); return; }
    getBus(number).then((b) => setForm({
      number: b.number, driverName: b.driver?.name || '', driverPhone: b.driver?.phone || '',
      rows: b.stops.map((s, i) => ({ stop: s, min: b.offsets[i] })), departures: b.departures, returns: b.returns || [],
    })).catch(setLoadErr);
  };
  useEffect(load, [number]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = isNew ? 'Add Route' : `Edit Bus ${number}`;
  const err = loadErr || (stopsRes.status === 'error' && stopsRes.error);
  if (err) return err.kind === 'not_found'
    ? <Screen title={title} back><EmptyState icon="bus" title="Bus not found">It may have been deleted.</EmptyState></Screen>
    : <ErrorPage error={err} onRetry={() => { load(); stopsRes.reload(); }} title={title} />;
  if (!form || stopsRes.status !== 'ready') return <Screen title={title} back nav={false}><Loading text="Loading route…" /><Skeleton n={4} h={56} /></Screen>;

  const stops = stopsRes.data;
  const set = (patch) => { setForm({ ...form, ...patch }); };
  const setRow = (i, patch) => { set({ rows: form.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }); setErrs({ ...errs, stops: '' }); };
  const move = (i, d) => { const rows = [...form.rows]; [rows[i], rows[i + d]] = [rows[i + d], rows[i]]; set({ rows }); };
  const addTime = (key) => {
    const t = time[key];
    if (!/^\d{2}:\d{2}$/.test(t)) { setErrs({ ...errs, [key]: 'Choose a time first.' }); return; }
    if (form[key].includes(t)) { setErrs({ ...errs, [key]: 'This time is already on the list.' }); return; }
    set({ [key]: [...form[key], t].sort() });
    setTime({ ...time, [key]: '' });
    setErrs({ ...errs, [key]: '' });
  };
  // One list of trip times with remove buttons and an "Add a time" field.
  const times = (key, empty) => (
    <>
      {form[key].length === 0 ? <p className="caption">{empty}</p> : (
        <div className="chips">
          {form[key].map((t) => (
            <span key={t} className="chip">{fmtTime(toMinutes(t))}<button className="x" aria-label={`Remove ${fmtTime(toMinutes(t))}`} onClick={() => set({ [key]: form[key].filter((x) => x !== t) })}><Icon name="close" size={18} /></button></span>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <div className="grow" style={{ flex: 1 }}>
          <Field id={`rt-${key}`} label="Add a time" type="time" value={time[key]} error={errs[key]} onChange={(e) => { setTime({ ...time, [key]: e.target.value }); setErrs({ ...errs, [key]: '' }); }} />
        </div>
        <Button kind="secondary" className="small" style={{ marginTop: 28 }} onClick={() => addTime(key)}>Add</Button>
      </div>
    </>
  );

  const save = async () => {
    setToast('');
    const e = {};
    if (form.rows.some((r) => !r.stop)) e.stops = 'Choose a stop on every row, or remove the empty row.';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy('save');
    try {
      const body = { number: form.number, stops: form.rows.map((r) => r.stop), offsets: form.rows.map((r) => Number(r.min)), departures: form.departures, returns: form.returns, driver: { name: form.driverName, phone: form.driverPhone } };
      const saved = await adminSaveBus(isNew ? null : number, body);
      nav('/admin/routes', { replace: true, state: { toast: `Bus ${saved.number} saved. Students see the change now.` } });
    } catch (ex) {
      if (ex.kind === 'session') return;
      if (ex.fields) setErrs(ex.fields);
      else setToast(offlineText(ex, 'save the route'));
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    setConfirmDelete(false);
    setBusy('delete');
    try {
      await adminDeleteBus(number);
      nav('/admin/routes', { replace: true, state: { toast: `Bus ${number} deleted.` } });
    } catch (ex) {
      if (ex.kind === 'session') return;
      setToast(offlineText(ex, 'delete the route'));
    } finally {
      setBusy('');
    }
  };

  return (
    <Screen title={title} back nav={false} backDisabled={!!busy}
      below={toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}
      footer={(<>
        <Button loading={busy === 'save'} loadingText="Saving…" disabled={!!busy} onClick={save}>Save route</Button>
        {!isNew && <Button kind="secondary" loading={busy === 'delete'} loadingText="Deleting…" disabled={!!busy} onClick={() => setConfirmDelete(true)}>Delete route</Button>}
      </>)}>
      <span className="tag">Admin portal</span>
      {isNew && <Field id="rt-number" label="Bus number" inputMode="numeric" value={form.number} hint="1 to 3 digits, for example 30" error={errs.number}
        onChange={(e) => { set({ number: e.target.value.replace(/\D/g, '').slice(0, 3) }); setErrs({ ...errs, number: '' }); }} />}

      <h2 className="h2">Stops, in order</h2>
      <p className="caption">Minutes are counted from the first stop. The last stop is usually FAST Campus.</p>
      <div className="stack">
        <div className="stop-row head" aria-hidden="true"><span /><span>Stop</span><span style={{ textAlign: 'center' }}>Min</span><span /></div>
        {form.rows.map((r, i) => (
          <div key={i} className="stop-row">
            <span className="num" aria-hidden="true">{i + 1}</span>
            <div className="input-wrap small">
              <select aria-label={`Stop ${i + 1}`} value={r.stop} onChange={(e) => setRow(i, { stop: e.target.value })}>
                <option value="">Choose a stop</option>
                {stops.map((s) => <option key={s.id} value={s.id} disabled={s.id !== r.stop && form.rows.some((x) => x.stop === s.id)}>{s.name}</option>)}
              </select>
            </div>
            <div className="input-wrap small">
              <input aria-label={`Minutes from first stop to stop ${i + 1}`} inputMode="numeric" value={r.min} disabled={i === 0}
                onChange={(e) => setRow(i, { min: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
            </div>
            <span className="tools">
              <button className="icon-btn" aria-label={`Move stop ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="up" /></button>
              <button className="icon-btn" aria-label={`Move stop ${i + 1} down`} disabled={i === form.rows.length - 1} onClick={() => move(i, 1)}><Icon name="down" /></button>
              <button className="icon-btn danger" aria-label={`Remove stop ${i + 1}`} disabled={form.rows.length <= 2} onClick={() => set({ rows: form.rows.filter((_, j) => j !== i) })}><Icon name="remove" size={20} /></button>
            </span>
          </div>
        ))}
      </div>
      {errs.stops && <div className="field-error" role="alert"><Icon name="error" size={18} />{errs.stops}</div>}
      <Button kind="secondary" disabled={form.rows.length >= 20} onClick={() => set({ rows: [...form.rows, { stop: '', min: (Number(form.rows[form.rows.length - 1]?.min) || 0) + 5 }] })}><Icon name="add" />Add a stop</Button>

      <h2 className="h2">Morning trips</h2>
      <p className="caption">Times the bus leaves the first stop for FAST Campus.</p>
      {times('departures', 'No morning trips yet. Students will see “No timings available today”.')}

      <h2 className="h2">Evening trips</h2>
      <p className="caption">Times the bus leaves FAST Campus. It runs the stops in reverse order.</p>
      {times('returns', 'No evening trips.')}

      <h2 className="h2">Driver</h2>
      <Field id="rt-driver" label="Driver’s name" value={form.driverName} error={errs.driverName} autoComplete="off"
        onChange={(e) => { set({ driverName: e.target.value }); setErrs({ ...errs, driverName: '' }); }} />
      <Field id="rt-phone" label="Driver’s mobile number" inputMode="numeric" value={form.driverPhone} hint="11 digits; students can call this number" error={errs.driverPhone}
        onChange={(e) => { set({ driverPhone: e.target.value.replace(/\D/g, '').slice(0, 11) }); setErrs({ ...errs, driverPhone: '' }); }} />

      {confirmDelete && (
        <Dialog title={`Delete Bus ${number}?`} actions={(<>
          <Button kind="danger" onClick={remove}>Delete route</Button>
          <Button kind="secondary" onClick={() => setConfirmDelete(false)}>Keep route</Button>
        </>)}>
          <p>Students will no longer see Bus {number} in search, the map, the stop list or the chatbot. This cannot be undone.</p>
        </Dialog>
      )}
    </Screen>
  );
}

// ---------- S-26 Problem Reports ----------
const TYPE_LABEL = { timing: 'Wrong timing', stop: 'Wrong stop', driver: 'Wrong driver details', other: 'Something else' };

export function ProblemReports() {
  const nav = useNavigate();
  const [tab, setTab] = useState('open');
  const res = useLoad(adminReports, []);
  const [busy, setBusy] = useState(null);
  const [toast, setToast] = useState(null);
  if (res.status === 'error' && res.error.kind === 'server') return <ErrorPage error={res.error} onRetry={res.reload} title="Problem Reports" />;
  const all = res.data || [];
  const list = all.filter((r) => r.status === tab);
  const openCount = all.filter((r) => r.status === 'open').length;

  const resolve = async (r) => {
    setBusy(r.id);
    setToast(null);
    try {
      await adminResolveReport(r.id);
      setToast({ kind: 'success', text: 'Marked as resolved.' });
      res.reload();
    } catch (ex) {
      if (ex.kind === 'session') return;
      if (ex.kind === 'decided') { res.reload(); return; }
      setToast({ kind: 'error', text: offlineText(ex, 'update the report'), retry: () => resolve(r) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Problem Reports" back
      below={toast && <Toast kind={toast.kind} action={toast.retry && 'Retry'} onAction={toast.retry} onClose={() => setToast(null)} timeout={toast.kind === 'success' ? 2500 : undefined}>{toast.text}</Toast>}>
      <span className="tag">Admin portal</span>
      <Segmented label="Report status" value={tab} onChange={setTab}
        options={[{ value: 'open', label: `Open${res.status === 'ready' ? ` (${openCount})` : ''}` }, { value: 'resolved', label: 'Resolved' }]} />
      {res.status === 'loading' && (<><Loading text="Loading reports…" /><Skeleton n={3} h={120} /></>)}
      {res.status === 'error' && (
        <EmptyState error icon="wifiOff" title="Couldn’t load reports" actions={<Button onClick={res.reload}>Try again</Button>}>Check your connection and try again.</EmptyState>
      )}
      {res.status === 'ready' && list.length === 0 && (
        <EmptyState icon="flag" title={tab === 'open' ? 'No open reports' : 'No resolved reports'}>
          {tab === 'open' ? 'When students report a wrong timing or stop, it appears here.' : 'Reports you resolve appear here.'}
        </EmptyState>
      )}
      {res.status === 'ready' && list.map((r) => (
        <div key={r.id} className="card stack">
          <div className="row-between">
            <span className="body-strong" style={{ fontSize: 18 }}>Bus {r.bus} · {TYPE_LABEL[r.type]}</span>
          </div>
          {r.comment ? <p>“{r.comment}”</p> : <p className="caption">No details given.</p>}
          <p className="caption">{r.name ? `${r.name} (${r.roll})` : 'Sent without signing in'} · {new Date(r.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
          {r.status === 'open' ? (
            <div className="stack">
              <Button kind="secondary" onClick={() => nav(`/admin/routes/${r.bus}`)}><Icon name="edit" />Edit Bus {r.bus}</Button>
              <Button loading={busy === r.id} loadingText="Saving…" disabled={busy !== null} onClick={() => resolve(r)}>Mark as resolved</Button>
            </div>
          ) : <span className="status confirmed"><Icon name="success" size={18} />Resolved</span>}
        </div>
      ))}
    </Screen>
  );
}

// ---------- S-27 Post Announcements (FR-11, UC-05) ----------
// The newest announcement shows first on Home (S-02) and Announcements (S-10).
export function AdminAnnouncements() {
  const res = useLoad(getAnnouncements, []);
  const [form, setForm] = useState({ title: '', body: '' });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState(null);
  const [confirm, setConfirm] = useState(null);
  if (res.status === 'error' && res.error.kind === 'server') return <ErrorPage error={res.error} onRetry={res.reload} title="Announcements" />;

  const post = async () => {
    setToast(null);
    const e = {};
    if (!form.title.trim()) e.title = 'Enter a title.';
    if (!form.body.trim()) e.body = 'Enter the announcement.';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy('post');
    try {
      await adminPostAnnouncement(form);
      setForm({ title: '', body: '' });
      setToast({ kind: 'success', text: 'Announcement posted. Students see it on Home now.' });
      res.reload();
    } catch (ex) {
      if (ex.kind === 'session') return;
      if (ex.fields) setErrs(ex.fields);
      else setToast({ kind: 'error', text: offlineText(ex, 'post the announcement') });
    } finally {
      setBusy('');
    }
  };

  const remove = async (a) => {
    setConfirm(null);
    setBusy(a.id);
    try {
      await adminDeleteAnnouncement(a.id);
      setToast({ kind: 'success', text: 'Announcement deleted.' });
      res.reload();
    } catch (ex) {
      if (ex.kind === 'session') return;
      setToast({ kind: 'error', text: ex.kind === 'not_found' ? 'This announcement was already deleted.' : offlineText(ex, 'delete the announcement') });
      if (ex.kind === 'not_found') res.reload();
    } finally {
      setBusy('');
    }
  };

  return (
    <Screen title="Announcements" back below={toast && <Toast kind={toast.kind} onClose={() => setToast(null)} timeout={toast.kind === 'success' ? 3000 : undefined}>{toast.text}</Toast>}>
      <span className="tag">Admin portal</span>
      <h2 className="h2">Post an announcement</h2>
      <Field id="an-title" label="Title" value={form.title} maxLength={60} error={errs.title} hint={`${form.title.length}/60`}
        onChange={(e) => { setForm({ ...form, title: e.target.value }); setErrs({ ...errs, title: '' }); }} />
      <div className="field">
        <label htmlFor="an-body">Announcement</label>
        <div className={`input-wrap ${errs.body ? 'error' : ''}`}>
          <textarea id="an-body" rows={4} maxLength={300} value={form.body} aria-invalid={!!errs.body} aria-describedby="an-body-msg"
            onChange={(e) => { setForm({ ...form, body: e.target.value }); setErrs({ ...errs, body: '' }); }} />
        </div>
        {errs.body
          ? <div id="an-body-msg" className="field-error" role="alert"><Icon name="error" size={18} />{errs.body}</div>
          : <p id="an-body-msg" className="caption">{form.body.length}/300 · shown to every student on Home</p>}
      </div>
      <Button loading={busy === 'post'} disabled={!!busy} onClick={post}><Icon name="campaign" />Post announcement</Button>

      <h2 className="h2">Posted</h2>
      {res.status === 'loading' && <Skeleton n={2} h={96} />}
      {res.status === 'error' && <EmptyState error icon="wifiOff" title="Couldn’t load announcements" actions={<Button onClick={res.reload}>Try again</Button>}>Check your connection and try again.</EmptyState>}
      {res.status === 'ready' && res.data.length === 0 && <EmptyState icon="campaign" title="No announcements">Announcements you post appear here and on Home.</EmptyState>}
      {res.status === 'ready' && res.data.map((a) => (
        <article key={a.id} className="card stack">
          <div className="row-between">
            <h3 className="body-strong" style={{ fontSize: 18, margin: 0 }}>{a.title}</h3>
            <span className="caption">{fmtDay(a.date, { day: 'numeric', month: 'short' })}</span>
          </div>
          <p>{a.body}</p>
          <Button kind="text" className="small" disabled={!!busy} loading={busy === a.id} style={{ alignSelf: 'flex-start', color: 'var(--error)' }} onClick={() => setConfirm(a)}>Delete</Button>
        </article>
      ))}

      {confirm && (
        <Dialog title="Delete this announcement?" actions={(<>
          <Button kind="danger" onClick={() => remove(confirm)}>Delete</Button>
          <Button kind="secondary" onClick={() => setConfirm(null)}>Keep it</Button>
        </>)}>
          <p>“{confirm.title}” will be removed from Home and Announcements for every student.</p>
        </Dialog>
      )}
    </Screen>
  );
}
