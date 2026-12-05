// S-03 Search Bus, S-04 Search Results, S-09 Suggested Stops.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../icons.jsx';
import { Button, EmptyState, Field, Loading, Screen, Segmented, Skeleton, Toast, useLoad } from '../components.jsx';
import { fmtTime, searchBuses, suggestStops, suggestedStops } from '../api.js';
import { setState, useStore } from '../store.js';
import { ErrorPage } from './AppStates.jsx';

export function SearchBus() {
  const nav = useNavigate();
  const mode = useStore((s) => s.searchMode);
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [st, setSt] = useState({ status: 'idle', list: [] });
  const seq = useRef(0);

  const lookup = (text) => {
    const my = ++seq.current;
    if (text.trim().length < 2) { setSt({ status: 'idle', list: [] }); return; }
    setSt((s) => ({ ...s, status: 'loading' }));
    suggestStops(text.trim()).then(
      (list) => my === seq.current && setSt({ status: 'ready', list }),
      (error) => my === seq.current && setSt({ status: 'error', list: [], error }),
    );
  };
  useEffect(() => {
    const id = setTimeout(() => lookup(q), 250);
    return () => clearTimeout(id);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (name) => nav(`/results?q=${encodeURIComponent(name)}&mode=${mode}`);
  const submit = (e) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    if (st.list[0]) open(st.list[0].name);
    else open(q.trim());
  };

  if (st.status === 'error' && st.error.kind === 'server') return <ErrorPage error={st.error} onRetry={() => lookup(q)} title="Search Bus" />;

  return (
    <Screen title="Search Bus" back below={st.status === 'error' && (
      <Toast action="Retry" onAction={() => lookup(q)}>Couldn’t load stops. Check your connection and try again.</Toast>
    )}>
      <Segmented label="Search type" value={mode} onChange={(m) => setState({ searchMode: m })}
        options={[{ value: 'stop', label: 'By stop' }, { value: 'destination', label: 'By destination' }]} />
      <form onSubmit={submit}>
        <Field id="stop" label={mode === 'stop' ? 'Stop name' : 'Destination'} icon="search" value={q} autoComplete="off"
          placeholder={mode === 'stop' ? 'e.g. Peoples Colony' : 'e.g. FAST Campus'} enterKeyHint="search"
          onChange={(e) => setQ(e.target.value)} hint="Type at least 2 letters" />
      </form>
      {st.status === 'loading' && <Loading text="Looking for stops…" />}
      {st.status === 'ready' && st.list.length > 0 && (
        <>
          <h2 className="h2">Suggestions</h2>
          {st.list.map((s, i) => (
            <button key={s.id} className={`card ${i === 0 ? 'selected' : ''}`} onClick={() => open(s.name)}>
              <Icon name="place" style={{ color: 'var(--primary)' }} />
              <span className="grow">
                <span className="body-strong" style={{ display: 'block', fontSize: 18 }}>{s.name}</span>
                <span className="caption" style={{ fontSize: 16 }}>Buses {s.buses.join(', ')}</span>
              </span>
              <Icon name="chevron" className="chev" />
            </button>
          ))}
        </>
      )}
      {st.status === 'ready' && st.list.length === 0 && (
        <div className="note info">
          <Icon name="info" />
          <div className="stack">
            <p>No stop is called “{q.trim()}”.</p>
            <Button kind="secondary" onClick={() => nav(`/suggested?q=${encodeURIComponent(q.trim())}`)}>See suggested stops</Button>
          </div>
        </div>
      )}
    </Screen>
  );
}

export function SearchResults() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const q = params.get('q') || '';
  const mode = params.get('mode') || 'stop';
  const res = useLoad(() => searchBuses(q, mode), [q, mode]);

  if (res.status === 'error' && res.error.kind === 'server') return <ErrorPage error={res.error} onRetry={res.reload} title="Search Results" />;
  const n = res.data?.results.length || 0;
  return (
    <Screen title="Search Results" back>
      <Field id="your-stop" label={mode === 'stop' ? 'Your stop' : 'Your destination'} icon="search" value={q} readOnly
        hint={res.status === 'ready' && n > 0 ? `${n} ${n === 1 ? 'bus stops' : 'buses stop'} here` : undefined} />
      {res.status === 'loading' && (<><Loading text="Searching for buses…" /><Skeleton n={3} /></>)}
      {res.status === 'error' && (
        <EmptyState error icon="wifiOff" title="Couldn’t load results" actions={(<>
          <Button onClick={res.reload}>Try again</Button>
          <Button kind="secondary" onClick={() => nav(-1)}>Go back</Button>
        </>)}>Check your connection and try again.</EmptyState>
      )}
      {res.status === 'ready' && n === 0 && (
        <EmptyState icon="search" title="No results found" actions={(<>
          <Button onClick={() => nav(`/suggested?q=${encodeURIComponent(q)}`)}>See suggested stops</Button>
          <Button kind="text" style={{ width: '100%' }} onClick={() => nav(`/search?q=${encodeURIComponent(q)}`)}>Change stop</Button>
        </>)}>We could not find a bus for “{q}”. Check the spelling or see suggested stops.</EmptyState>
      )}
      {res.status === 'ready' && n > 0 && (
        <>
          <h2 className="h2">{mode === 'stop' ? 'Buses at this stop' : `Buses to ${res.data.stop.name}`}</h2>
          {res.data.results.map((b) => (
            <button key={b.number} className="card" onClick={() => nav(`/bus/${b.number}?stop=${encodeURIComponent(mode === 'stop' ? res.data.stop.id : '')}`)}>
              <span className="badge">{b.number}</span>
              <span className="grow">
                <span className="body-strong" style={{ display: 'block', fontSize: 18 }}>Bus {b.number}</span>
                <span style={{ color: 'var(--text-2)' }}>
                  {mode === 'stop' ? `To ${b.to}` : `From ${b.from}`} · next {fmtTime(b.next.mins)}{b.next.tomorrow ? ' tomorrow' : ''}
                </span>
              </span>
              <Icon name="chevron" className="chev" />
            </button>
          ))}
        </>
      )}
    </Screen>
  );
}

export function SuggestedStops() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const q = params.get('q') || '';
  const res = useLoad(() => suggestedStops(q), [q]);
  const pick = (name) => { setState({ searchMode: 'stop' }); nav(`/results?q=${encodeURIComponent(name)}&mode=stop`); };
  if (res.status === 'error' && res.error.kind === 'server') return <ErrorPage error={res.error} onRetry={res.reload} title="Suggested Stops" />;
  if (res.status !== 'ready') {
    return (
      <Screen title="Suggested Stops" back>
        {res.status === 'loading' ? (<><Loading text="Finding similar stops…" /><Skeleton n={4} h={64} /></>) : (
          <EmptyState error icon="wifiOff" title="Couldn’t load suggestions" actions={<Button onClick={res.reload}>Try again</Button>}>Check your connection and try again.</EmptyState>
        )}
      </Screen>
    );
  }
  const { nearby, famous } = res.data;
  return (
    <Screen title="Suggested Stops" back>
      <p>We could not find “{q}”. Did you mean one of these?</p>
      <h2 className="h2">Nearby stops</h2>
      {nearby.map((s) => (
        <button key={s.id} className="card" onClick={() => pick(s.name)}>
          <Icon name="place" style={{ color: 'var(--primary)' }} />
          <span className="grow">
            <span className="body-strong" style={{ display: 'block' }}>{s.name}</span>
            <span className="caption">Buses {s.buses.join(', ')}</span>
          </span>
          <Icon name="chevron" className="chev" />
        </button>
      ))}
      <h2 className="h2">Famous places</h2>
      {famous.map((p) => (
        <button key={p.name} className="card" onClick={() => pick(p.stop.name)}>
          <Icon name="place" style={{ color: 'var(--amber)' }} />
          <span className="grow">
            <span className="body-strong" style={{ display: 'block' }}>{p.name}</span>
            <span className="caption">Stop: {p.stop.name} · Buses {p.buses.join(', ')}</span>
          </span>
          <Icon name="chevron" className="chev" />
        </button>
      ))}
    </Screen>
  );
}
