// S-02 Home (with the list of all bus routes, FR-01) and S-10 Announcements.
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../icons.jsx';
import { Button, EmptyState, Screen, Skeleton, Toast, fmtDay, useLoad } from '../components.jsx';
import { fmtTime, getAnnouncements, getBuses, nextAtStop, nextReturnAtStop, shuttleOpen } from '../api.js';
import { currentUser, setState, useStore } from '../store.js';
import { useT } from '../i18n.js';
import { ErrorPage } from './AppStates.jsx';

export function Home() {
  const t = useT();
  const nav = useNavigate();
  useStore();
  const user = currentUser();
  const ann = useLoad(getAnnouncements, []);
  const routes = useLoad(getBuses, []);
  const open = shuttleOpen();
  const showTicket = !user || user.hostel; // signed-out users see it and are asked to sign in

  const go = (mode) => { setState({ searchMode: mode }); nav('/search'); };

  if (ann.status === 'error' && ann.error.kind === 'server') return <ErrorPage error={ann.error} onRetry={ann.reload} title="FAST TRAVEL" back={false} />;

  return (
    <Screen title="FAST TRAVEL" below={ann.status === 'error' && (
      <Toast action="Retry" onAction={ann.reload}>No internet. Check your connection and try again.</Toast>
    )}>
      <h2 className="h1">{t('Find your bus')}</h2>
      <button className="mode-card filled" onClick={() => go('stop')}>
        <span className="circle"><Icon name="place" /></span>
        <span className="grow" style={{ flex: 1 }}>
          <span className="title" style={{ display: 'block' }}>{t('Search by Stop')}</span>
          <span>{t('I am at a stop. Which buses come here?')}</span>
        </span>
        <Icon name="chevron" />
      </button>
      <button className="mode-card outlined" onClick={() => go('destination')}>
        <span className="circle"><Icon name="search" /></span>
        <span style={{ flex: 1 }}>
          <span className="title" style={{ display: 'block' }}>{t('Search by Destination')}</span>
          <span>{t('I know where I am going. Which bus goes there?')}</span>
        </span>
        <Icon name="chevron" style={{ color: 'var(--primary)' }} />
      </button>

      <div className="banner amber">
        <div style={{ flex: 1 }}>
          <div className="h2">{t('Friday Shuttle')}</div>
          <p>{open ? t('Registration closes Thursday 6 PM') : t('Registration opens Saturday')}</p>
        </div>
        <Button kind="dark" disabled={!open} onClick={() => nav('/shuttle')}>{t('Register')}</Button>
      </div>

      {showTicket && (
        <div className="banner tint">
          <div style={{ flex: 1 }}>
            <div className="h2">{t('Buy a Ticket')}</div>
            <p>{t('Rs 300 · 5 PM bus · any day except Friday')}</p>
          </div>
          <Button className="small" onClick={() => nav('/ticket')}>{t('Buy')}</Button>
        </div>
      )}

      <div className="row-between">
        <h2 className="h2">{t('Announcements')}</h2>
        <Link to="/announcements" className="link" style={{ display: 'grid', placeItems: 'center' }}>{t('See all')}</Link>
      </div>
      {ann.status === 'loading' && (<><p className="caption" role="status">Loading announcements…</p><Skeleton n={1} h={88} /></>)}
      {ann.status === 'error' && <p className="caption">Announcements could not be loaded.</p>}
      {ann.status === 'ready' && ann.data.slice(0, 2).map((a) => (
        <Link key={a.id} to="/announcements" className="card" style={{ display: 'block' }}>
          <div className="body-strong" style={{ fontSize: 18 }}>{a.title}</div>
          <p style={{ color: 'var(--text-2)' }}>{a.body}</p>
        </Link>
      ))}

      <h2 className="h2" id="routes-h">{t('All bus routes')}</h2>
      {routes.status === 'loading' && <Skeleton n={3} h={72} />}
      {routes.status === 'error' && (
        <div className="card row-between"><span className="caption">Routes could not be loaded.</span><Button kind="text" className="small" onClick={routes.reload}>Retry</Button></div>
      )}
      {routes.status === 'ready' && (
        <ul className="stack" aria-labelledby="routes-h" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {routes.data.map((b) => <li key={b.number}><RouteCard b={b} /></li>)}
        </ul>
      )}
    </Screen>
  );
}

// One route on Home: number, ends, and when the next trip leaves.
function RouteCard({ b }) {
  const morning = nextAtStop(b, b.stops[0]);
  const evening = nextReturnAtStop(b, b.stops[b.stops.length - 1]);
  const next = [morning && { ...morning, at: b.from }, evening && { ...evening, at: b.to }]
    .filter(Boolean).sort((x, y) => (x.tomorrow - y.tomorrow) || x.mins - y.mins)[0];
  return (
    <Link to={`/bus/${b.number}`} className="card" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <span className={`badge ${next ? '' : 'muted'}`}>{b.number}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="body-strong" style={{ display: 'block' }}>{b.from} → {b.to}</span>
        <span className="caption" style={{ display: 'block' }}>
          {next ? `Next: ${fmtTime(next.mins)}${next.tomorrow ? ' tomorrow' : ''} from ${next.at}` : 'No trips today'}
        </span>
      </span>
      <Icon name="chevron" className="chev" />
    </Link>
  );
}

export function Announcements() {
  const ann = useLoad(getAnnouncements, []);
  const empty = useStore((s) => s.sim.noAnnouncements);
  if (ann.status === 'error') return <ErrorPage error={ann.error} onRetry={ann.reload} title="Announcements" />;
  const list = empty ? [] : ann.data || [];
  return (
    <Screen title="Announcements" back>
      {ann.status === 'loading' && <Skeleton n={3} h={96} />}
      {ann.status === 'ready' && list.length === 0 && (
        <EmptyState icon="campaign" title="No announcements">You are up to date. New announcements from the transport office will appear here.</EmptyState>
      )}
      {ann.status === 'ready' && list.map((a) => (
        <article key={a.id} className="card stack">
          <div className="row-between">
            <h2 className="body-strong" style={{ fontSize: 18, margin: 0 }}>{a.title}</h2>
            <span className="caption">{fmtDay(a.date, { day: 'numeric', month: 'short' })}</span>
          </div>
          <p>{a.body}</p>
        </article>
      ))}
    </Screen>
  );
}
