// Shared components: one React component for each Figma component set (Section 2.3).
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import Icon from './icons.jsx';
import { useT } from './i18n.js';

export function TopBar({ title, back, onBack, backDisabled, right }) {
  const nav = useNavigate();
  return (
    <header className={`topbar ${back ? 'has-back' : ''}`}>
      {back ? (
        <button className="icon-btn" aria-label="Back" disabled={backDisabled} onClick={onBack || (() => nav(-1))}>
          <Icon name="back" />
        </button>
      ) : (
        <Icon name="bus" size={28} />
      )}
      <h1>{title}</h1>
      {right && <div style={{ marginLeft: 'auto' }}>{right}</div>}
    </header>
  );
}

const TABS = [
  { to: '/home', label: 'Home', icon: 'home', match: ['/home', '/announcements', '/shuttle', '/ticket', '/payment', '/payment-result'] },
  { to: '/search', label: 'Search Bus', icon: 'search', match: ['/search', '/results', '/bus', '/suggested'] },
  { to: '/chat', label: 'AI Chatbot', icon: 'chat', match: ['/chat'] },
  { to: '/profile', label: 'Profile', icon: 'person', match: ['/profile', '/tickets', '/admin', '/settings', '/language', '/notifications', '/signin', '/create-account'] },
];

export function BottomNav({ active }) {
  const t = useT();
  const loc = useLocation();
  const path = active || loc.pathname;
  return (
    <nav className="bottomnav" aria-label="Main">
      {TABS.map((tab) => {
        const on = tab.match.some((m) => path === m || path.startsWith(m + '/') || path.startsWith(m + '?'));
        return (
          <NavLink key={tab.to} to={tab.to} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>
            <span className="pill"><Icon name={tab.icon} /></span>
            {t(tab.label)}
          </NavLink>
        );
      })}
    </nav>
  );
}

// A screen: top bar, scrolling content, optional fixed footer, bottom tabs.
export function Screen({ title, back, onBack, backDisabled, footer, nav = true, children, center, contentRef, below }) {
  return (
    <>
      <TopBar title={title} back={back} onBack={onBack} backDisabled={backDisabled} />
      <main className={`content ${center ? 'center' : ''}`} ref={contentRef}>{children}</main>
      {below}
      {footer && <div className="footer-actions">{footer}</div>}
      {nav && <BottomNav />}
    </>
  );
}

export function Button({ kind = 'primary', loading, loadingText, children, className = '', ...rest }) {
  return (
    <button className={`btn ${kind} ${className}`} disabled={loading || rest.disabled} aria-busy={loading || undefined} {...rest}>
      {loading ? (<><span className="spinner" style={{ width: 20, height: 20 }} />{loadingText || children}</>) : children}
    </button>
  );
}

export function Field({ id, label, hint, error, icon, right, disabled, inputRef, ...input }) {
  const hintId = `${id}-hint`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`input-wrap ${error ? 'error' : ''} ${disabled ? 'disabled' : ''}`}>
        {icon && <Icon name={icon} style={{ color: 'var(--text-2)' }} />}
        <input id={id} ref={inputRef} disabled={disabled} aria-invalid={!!error} aria-describedby={hint || error ? hintId : undefined} {...input} />
        {right}
      </div>
      {error && error.trim() ? (
        <div className="field-error" id={hintId} role="alert"><Icon name="error" size={18} />{error}</div>
      ) : hint ? (
        <p className="caption" id={hintId}>{hint}</p>
      ) : null}
    </div>
  );
}

export function Toast({ kind = 'error', children, action, onAction, onClose, timeout }) {
  useEffect(() => {
    if (!timeout || !onClose) return undefined;
    const id = setTimeout(onClose, timeout);
    return () => clearTimeout(id);
  }, [timeout, onClose]);
  return (
    <div className={`toast ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon name={kind === 'error' ? 'error' : 'success'} />
      <div className="grow">{children}</div>
      {action && <button className="btn text small" onClick={onAction}>{action}</button>}
      {!action && onClose && <button className="icon-btn" aria-label="Close" onClick={onClose} style={{ width: 40, height: 40 }}><Icon name="close" size={20} /></button>}
    </div>
  );
}

export function Dialog({ title, children, actions, labelledBy = 'dlg-title' }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('input, button')?.focus(); }, []);
  return (
    <div className="scrim">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={labelledBy} ref={ref}>
        <h2 className="h2" id={labelledBy}>{title}</h2>
        {children}
        <div className="stack">{actions}</div>
      </div>
    </div>
  );
}

export function EmptyState({ icon = 'info', title, children, actions, error }) {
  return (
    <div className={`empty ${error ? 'error' : ''}`} role={error ? 'alert' : undefined}>
      <div className="ring"><Icon name={icon} size={32} /></div>
      <h2 className="h2">{title}</h2>
      {children && <p className="caption" style={{ fontSize: 16, lineHeight: '24px' }}>{children}</p>}
      {actions && <div className="stack" style={{ width: '100%' }}>{actions}</div>}
    </div>
  );
}

export function Loading({ text }) {
  return (
    <div className="loading-row" role="status" aria-live="polite">
      <span className="spinner" style={{ color: 'var(--primary)' }} />
      {text}
    </div>
  );
}

export function Skeleton({ h = 72, n = 3 }) {
  return Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" style={{ height: h }} aria-hidden="true" />);
}

const STATUS = {
  pending: { icon: 'clock', label: 'Pending confirmation' },
  confirmed: { icon: 'success', label: 'Confirmed' },
  rejected: { icon: 'cancel', label: 'Rejected' },
};
export function StatusChip({ status, label }) {
  const s = STATUS[status];
  return (
    <span className={`status ${status}`}>
      <Icon name={s.icon} size={18} />
      {label || s.label}
    </span>
  );
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

// Runs an async loader and tracks loading / error / data, with reload().
export function useLoad(fn, deps) {
  const [st, setSt] = useState({ status: 'loading', data: null, error: null });
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    const my = ++seq.current;
    setSt((s) => ({ ...s, status: 'loading', error: null }));
    fn().then(
      (data) => my === seq.current && setSt({ status: 'ready', data, error: null }),
      (error) => my === seq.current && setSt({ status: 'error', data: null, error }),
    );
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...st, reload: run };
}

export const fmtDay = (key, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', opts).replace(',', '');
};
