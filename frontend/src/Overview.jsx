import { useEffect, useState } from 'react';
import './extras.css';

const P = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', upload: 'M12 16V4m0 0L7 9m5-5l5 5M5 20h14',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0', plus: 'M12 5v14M5 12h14', check: 'M5 12l5 5 9-10',
  x: 'M6 6l12 12M18 6L6 18', spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  server: 'M4 5h16v6H4zM4 13h16v6H4zM8 8h.01M8 16h.01',
};
export const Icon = ({ n, s = 18 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
);

const ACTIVE = ['queued', 'provisioning', 'configuring', 'building', 'deploying'];
const TONE = { deployed: 'emerald', failed: 'coral', simulated: 'violet' };
const tone = (s) => TONE[s] || 'cyan';
const ts = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').getTime() : NaN);
const ago = (s) => { const d = (Date.now() - ts(s)) / 1000; if (!(d >= 0)) return ''; if (d < 60) return 'just now'; if (d < 3600) return `${Math.floor(d / 60)} min ago`; if (d < 86400) return `${Math.floor(d / 3600)} h ago`; return `${Math.floor(d / 86400)} d ago`; };
const dur = (d) => { const a = ts(d.created_at), b = ts(d.finished_at); if (!(b > a)) return ''; const s = Math.round((b - a) / 1000); return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };
const short = (u) => u.replace('https://', '').replace('github.com/', '');
const LABEL = { deployed: 'Live', failed: 'Failed', simulated: 'Simulated' };

function Donut({ list }) {
  const parts = [['Live', list.filter((d) => d.status === 'deployed').length, 'emerald'], ['Failed', list.filter((d) => d.status === 'failed').length, 'coral'],
    ['In progress', list.filter((d) => ACTIVE.includes(d.status)).length, 'cyan'], ['Simulated', list.filter((d) => d.status === 'simulated').length, 'violet']];
  const total = parts.reduce((a, p) => a + p[1], 0), C = 2 * Math.PI * 42; let off = 0;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 100 100" className="donut" role="img" aria-label="Deployments by status">
        <circle cx="50" cy="50" r="42" className="donut-bg" />
        {parts.filter((p) => p[1]).map(([l, n, t]) => { const len = (n / total) * C; const el = <circle key={l} cx="50" cy="50" r="42" className={`seg seg-${t}`} strokeDasharray={`${Math.max(len - 2, 0)} ${C}`} strokeDashoffset={-off} />; off += len; return el; })}
        <text x="50" y="55" textAnchor="middle" className="donut-n" transform="rotate(90 50 50)">{total}</text>
      </svg>
      <ul className="legend">{parts.map(([l, n, t]) => <li key={l}><i className={`dot-${t}`} />{l}<b>{n}</b></li>)}</ul>
    </div>
  );
}

function Bars({ list }) {
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6 + i); return d; });
  const counts = days.map((d) => list.filter((x) => new Date(ts(x.created_at)).toDateString() === d.toDateString()).length);
  const max = Math.max(1, ...counts);
  return (
    <div className="bars" role="img" aria-label="Deployments in the last 7 days">
      {days.map((d, i) => (
        <div key={i} className="bar-col"><span className="bar-n">{counts[i] || ''}</span><div className="bar" style={{ '--h': `${(counts[i] / max) * 100}%`, '--i': i }} /><small>{d.toLocaleDateString('en', { weekday: 'short' })}</small></div>
      ))}
    </div>
  );
}

export function Overview({ list, loaded, onOpen }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  if (!loaded) return <div className="ov-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="panel"><div className="skeleton" /><div className="skeleton short" /><div className="skeleton" /></div>)}</div>;
  const live = list.filter((d) => d.status === 'deployed');
  const envs = ['dev', 'staging', 'prod'].map((e) => [e, list.filter((d) => d.environment === e).length]);
  const maxEnv = Math.max(1, ...envs.map((e) => e[1]));
  const done = list.filter((d) => d.status === 'deployed' || d.status === 'failed');
  const rate = done.length ? Math.round((live.length / done.length) * 100) : null;
  return (
    <div className="ov">
      <div className="ov-grid">
        <section className="panel"><h3>Deployments by status</h3><Donut list={list} /></section>
        <section className="panel"><h3>Last 7 days</h3><Bars list={list} /></section>
        <section className="panel">
          <h3>Infrastructure</h3>
          <ul className="infra">
            <li><Icon n="server" s={16} /> Control server<b className="ok">Connected</b></li>
            <li><Icon n="check" s={16} /> Live applications<b>{live.length}</b></li>
            <li><Icon n="grid" s={16} /> Replicas running<b>{live.reduce((a, d) => a + d.replicas, 0)}</b></li>
            <li><Icon n="clock" s={16} /> Last deployment<b>{list[0] ? ago(list[0].created_at) : '—'}</b></li>
            <li><Icon n="spark" s={16} /> Success rate<b>{rate === null ? '—' : `${rate}%`}</b></li>
          </ul>
          <div className="envs">{envs.map(([e, n]) => <div key={e} className="env-row"><span>{e}</span><div className="env-track"><div className="env-fill" style={{ '--w': `${(n / maxEnv) * 100}%` }} /></div><b>{n}</b></div>)}</div>
        </section>
        <section className="panel">
          <h3>Recent activity</h3>
          {list.length === 0 && <p className="hint">No deployments yet.</p>}
          <ol className="timeline">
            {list.slice(0, 6).map((d, i) => (
              <li key={d.id} style={{ '--i': i }}><span className={`tl-dot dot-${tone(d.status)}`} /><button onClick={() => onOpen(d.id)}><b>{d.name}</b><small>{d.environment} · {LABEL[d.status] || 'In progress'}{dur(d) ? ` · ${dur(d)}` : ''}</small></button><time>{ago(d.created_at)}</time></li>
            ))}
          </ol>
        </section>
      </div>
      <h2 className="sec">Recent projects</h2>
      {list.length === 0 && <div className="panel empty">Nothing deployed yet. Open “Deploy” to start your first app.</div>}
      <div className="projects">
        {list.slice(0, 6).map((d, i) => {
          const port = d.app_url ? d.app_url.split(':').pop() : null;
          return (
            <article key={d.id} className={`project tone-${tone(d.status)}`} style={{ '--i': i }}>
              <header><h4>{d.name}</h4><span className={`status status-${d.status}`}>{LABEL[d.status] || 'In progress'}</span></header>
              <p className="repo"><Icon n="link" s={14} /> {short(d.repo_url)}</p>
              <div className="chips"><span className="chip">{d.environment}</span><span className="chip">{d.replicas} replica{d.replicas > 1 ? 's' : ''}</span>{port && <span className="chip">port {port}</span>}</div>
              <footer><small>{ago(d.created_at)}</small><span>{d.app_url && d.status === 'deployed' && <a href={d.app_url} target="_blank" rel="noreferrer">Open app</a>}<button onClick={() => onOpen(d.id)}>Details</button></span></footer>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function useToasts() {
  const [items, set] = useState([]);
  const push = (msg, tone = 'info') => { const id = Math.random(); set((a) => [...a, { id, msg, tone }]); setTimeout(() => set((a) => a.filter((x) => x.id !== id)), 4500); };
  return [items, push];
}
export const Toasts = ({ items }) => (
  <div className="toasts" role="status" aria-live="polite">{items.map((x) => <div key={x.id} className={`toast toast-${x.tone}`}><Icon n={x.tone === 'bad' ? 'x' : 'check'} s={16} />{x.msg}</div>)}</div>
);

export function Modal({ title, children, actions, onClose }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}><h3>{title}</h3>{children}<div className="modal-actions">{actions}</div></div>
    </div>
  );
}

export const EnvPicker = ({ value, onChange }) => (
  <div className="seg-ctl" role="radiogroup" aria-label="Environment">
    {['dev', 'staging', 'prod'].map((e) => <button type="button" key={e} role="radio" aria-checked={value === e} className={value === e ? 'on' : ''} onClick={() => onChange(e)}>{e}</button>)}
  </div>
);
export const Stepper = ({ value, min, max, onChange }) => (
  <div className="stepper">
    <button type="button" aria-label="Fewer replicas" disabled={value <= min} onClick={() => onChange(Number(value) - 1)}>−</button>
    <output>{value}</output>
    <button type="button" aria-label="More replicas" disabled={value >= max} onClick={() => onChange(Number(value) + 1)}>+</button>
  </div>
);
