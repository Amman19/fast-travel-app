// S-19 Admin: Ticket Requests and S-20 Admin: Ticket Request Details.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Icon from '../icons.jsx';
import { Button, Dialog, EmptyState, Field, Loading, Screen, Segmented, Skeleton, StatusChip, Toast, fmtDay, useLoad } from '../components.jsx';
import { adminDecide, adminRequests, getTicket } from '../api.js';
import { useStore } from '../store.js';
import { ErrorPage } from './AppStates.jsx';

export function AdminRequests() {
  const nav = useNavigate();
  const [tab, setTab] = useState('pending');
  const res = useLoad(adminRequests, []);
  if (res.status === 'error' && res.error.kind === 'server') return <ErrorPage error={res.error} onRetry={res.reload} title="Ticket Requests" />;
  const all = res.data || [];
  const count = all.filter((t) => t.status === 'pending').length;
  const list = all.filter((t) => t.status === tab).sort((a, b) => (tab === 'pending' ? a.createdAt - b.createdAt : (b.decidedAt || 0) - (a.decidedAt || 0)));
  const emptyText = { pending: ['No pending requests', 'New ticket payments will appear here.'], confirmed: ['No confirmed tickets', 'Tickets you confirm will appear here.'], rejected: ['No rejected tickets', 'Tickets you reject will appear here.'] }[tab];
  return (
    <Screen title="Ticket Requests" back>
      <span className="tag">Admin portal</span>
      <Segmented label="Request status" value={tab} onChange={setTab}
        options={[{ value: 'pending', label: `Pending${res.status === 'ready' ? ` (${count})` : ''}` }, { value: 'confirmed', label: 'Confirmed' }, { value: 'rejected', label: 'Rejected' }]} />
      {res.status === 'loading' && (<><Loading text="Loading requests…" /><Skeleton n={3} h={110} /></>)}
      {res.status === 'error' && (
        <EmptyState error icon="wifiOff" title="Couldn’t load requests" actions={(<>
          <Button onClick={res.reload}>Try again</Button>
          <Button kind="secondary" onClick={() => nav(-1)}>Go back</Button>
        </>)}>Check your connection and try again.</EmptyState>
      )}
      {res.status === 'ready' && list.length === 0 && <EmptyState icon="ticket" title={emptyText[0]}>{emptyText[1]}</EmptyState>}
      {res.status === 'ready' && list.map((t) => (
        <button key={t.id} className="card" onClick={() => nav(`/admin/${t.id}`)}>
          <span className="grow stack">
            <span className="row-between"><span className="body-strong" style={{ fontSize: 18 }}>{t.name}</span><span className="caption">{t.roll}</span></span>
            <span style={{ color: 'var(--text-2)' }}>{fmtDay(t.day)} · 5:00 PM · Rs {t.amount} · {t.method}</span>
            <StatusChip status={t.status} label={t.status === 'pending' ? 'Needs confirmation' : undefined} />
          </span>
          <Icon name="chevron" className="chev" />
        </button>
      ))}
    </Screen>
  );
}

export function AdminRequest() {
  const nav = useNavigate();
  const { id } = useParams();
  const t = useStore((s) => s.tickets.find((x) => x.id === id));
  const [loadErr, setLoadErr] = useState(null);
  useEffect(() => { setLoadErr(null); getTicket(id).catch(setLoadErr); }, [id]);
  const [dialog, setDialog] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState('');
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState(null); // { kind, text, retry? }

  if (!t && !loadErr) return <Screen title="Request Details" back nav={false}><Loading text="Loading request…" /><Skeleton n={2} h={120} /></Screen>;
  if (!t && loadErr.kind === 'not_found') return <Screen title="Request Details" back><EmptyState icon="ticket" title="Request not found" /></Screen>;
  if (!t) return <ErrorPage error={loadErr} onRetry={() => { setLoadErr(null); getTicket(id).catch(setLoadErr); }} title="Request Details" />;
  const decided = t.status !== 'pending';

  const decide = async (status, why) => {
    setBusy(status);
    setToast(null);
    try {
      await adminDecide(t.id, status, why);
      setToast({ kind: 'success', text: status === 'confirmed' ? 'Ticket confirmed. The student has been notified.' : 'Ticket rejected. The student has been told why.' });
    } catch (ex) {
      if (ex.kind === 'session') return;
      if (ex.kind === 'decided') { setToast({ kind: 'error', text: ex.message }); return; }
      setToast({ kind: 'error', text: ex.kind === 'offline' ? `Couldn’t ${status === 'confirmed' ? 'confirm' : 'reject'} the ticket. Check your connection and try again.` : `Couldn’t ${status === 'confirmed' ? 'confirm' : 'reject'} the ticket. Please try again in a moment.`, retry: () => decide(status, why) });
    } finally {
      setBusy('');
    }
  };
  const reject = () => {
    const r = reason.trim();
    if (!r) { setReasonErr('Add a reason so the student knows why.'); return; }
    if (r.length > 120) { setReasonErr('Keep the reason under 120 characters.'); return; }
    setDialog(false);
    decide('rejected', r);
  };

  return (
    <Screen title="Request Details" back nav={false}
      below={toast && <Toast kind={toast.kind} action={toast.retry && 'Retry'} onAction={toast.retry} onClose={() => setToast(null)} timeout={toast.kind === 'success' ? 4000 : undefined}>{toast.text}</Toast>}
      footer={(<>
        <Button loading={busy === 'confirmed'} loadingText="Confirming…" disabled={decided || !!busy} onClick={() => decide('confirmed')}>Confirm ticket</Button>
        <Button kind="secondary" loading={busy === 'rejected'} loadingText="Rejecting…" disabled={decided || !!busy} onClick={() => { setReason(''); setReasonErr(''); setDialog(true); }}>Reject</Button>
      </>)}>
      <span className="tag">Admin portal</span>
      <StatusChip status={t.status} />
      <dl className="card kv">
        <div><dt>Student</dt><dd>{t.name}</dd></div>
        <div><dt>Roll number</dt><dd>{t.roll}</dd></div>
        <div><dt>Residence</dt><dd>{t.residence}</dd></div>
        <div><dt>Travel day</dt><dd>{fmtDay(t.day)}</dd></div>
        <div><dt>Departure</dt><dd>{t.departure}</dd></div>
        <div><dt>Amount</dt><dd>Rs {t.amount}</dd></div>
        <div><dt>Payment method</dt><dd>{t.method}</dd></div>
        <div><dt>Payment reference</dt><dd>{t.reference}</dd></div>
      </dl>
      {t.status === 'rejected' && <div className="note error"><Icon name="error" /><p>Reason given: {t.reason}</p></div>}
      {dialog && (
        <Dialog title="Reject this ticket?" actions={(<>
          <Button kind="danger" onClick={reject}>Reject ticket</Button>
          <Button kind="secondary" onClick={() => setDialog(false)}>Keep request</Button>
        </>)}>
          <p>The student will be told the ticket was rejected. Add a reason so they know why.</p>
          <Field id="reason" label="Reason" value={reason} maxLength={140} onChange={(e) => { setReason(e.target.value); setReasonErr(''); }}
            hint={`${reason.trim().length}/120 characters`} error={reasonErr} placeholder="e.g. Payment reference could not be matched." />
        </Dialog>
      )}
    </Screen>
  );
}
