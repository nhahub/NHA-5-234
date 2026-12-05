import { useEffect, useRef, useState } from 'react';
import { api, setToken } from './api.js';
import { Icon, Overview, Toasts, useToasts, Modal, EnvPicker, Stepper } from './Overview.jsx';

const PIPELINE = [
  { key: 'provisioning', label: 'Create server' },
  { key: 'configuring', label: 'Configure server' },
  { key: 'building', label: 'Build image' },
  { key: 'deploying', label: 'Deploy to Kubernetes' },
];
const ACTIVE = ['queued', 'provisioning', 'configuring', 'building', 'deploying'];
const STATUS_TEXT = { queued: 'Queued', provisioning: 'Creating server', configuring: 'Configuring', building: 'Building image',
  deploying: 'Deploying', deployed: 'Live', simulated: 'Simulated', failed: 'Failed' };
const SESSION_KEY = 'autodeployers_session';

function stepState(dep, index) {
  if (dep.status === 'deployed' || dep.status === 'simulated') return 'done';
  const current = PIPELINE.findIndex((s) => s.key === dep.stage);
  if (current === -1) return 'waiting';
  if (index < current) return 'done';
  if (index === current) return dep.status === 'failed' ? 'failed' : 'active';
  return 'waiting';
}

function useCount(target) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(target); return; }
    let raf, start; const from = n;
    const tick = (t) => { start ??= t; const k = Math.min((t - start) / 600, 1); setN(Math.round(from + (target - from) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [target]);
  return n;
}
function Stat({ label, value, tone, i }) {
  const n = useCount(value);
  return <div className={`stat stat-${tone}`} style={{ '--i': i }}><span>{label}</span><strong>{n}</strong></div>;
}

function Status({ status }) {
  return <span className={`status status-${status}`} aria-label={`Deployment status: ${STATUS_TEXT[status] || status}`}>{STATUS_TEXT[status] || status}</span>;
}

// ---------------- Auth ----------------

function useSession() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)) || null; } catch { return null; }
  });
  useEffect(() => { setToken(session?.token || null); }, [session]);
  const login = (s) => { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); setSession(s); };
  const logout = () => { sessionStorage.removeItem(SESSION_KEY); setToken(null); setSession(null); };
  return { session, login, logout };
}

function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try { onLogin(await api.login(username.trim(), password)); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="login-screen">
      <form className="panel form login-form" onSubmit={submit}>
        <div className="brand-mark" aria-hidden="true">A</div>
        <h1>AutoDeployers</h1>
        <p className="hint">Sign in to deploy and manage apps.</p>
        <label>Username<input required autoFocus value={username} onChange={(e) => setUsername(e.target.value)} /></label>
        <label>Password<input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

// ---------------- Deploy form (admin only) ----------------

function DeployForm({ templates, onCreated }) {
  const [form, setForm] = useState({ name: '', repoUrl: '', environment: 'dev', replicas: 1, appPort: 3000, template: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((current) => ({ ...current, [k]: e.target.value }));

  function applyTemplate(id) {
    const t = templates.find((t) => t.id === id);
    setForm((f) => ({ ...f, template: id, appPort: t ? t.defaultPort : f.appPort, replicas: t ? t.defaultReplicas : f.replicas }));
  }

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const dep = await api.create({ ...form, replicas: Number(form.replicas), appPort: Number(form.appPort), template: form.template || null });
      setForm({ ...form, name: '', repoUrl: '' });
      onCreated(dep);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const selected = templates.find((t) => t.id === form.template);

  return (
    <form className="panel form" onSubmit={submit}>
      <h2>New deployment</h2>
      <label>Template
        <select value={form.template} onChange={(e) => applyTemplate(e.target.value)}>
          <option value="">Custom (no template)</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      {selected && <p className="hint">{selected.description}</p>}
      <label>Project name<input required value={form.name} onChange={set('name')} placeholder="my-shop-api" /></label>
      <label>Repository URL<input required value={form.repoUrl} onChange={set('repoUrl')} placeholder={selected?.sampleRepoUrl || 'https://github.com/user/repo'} /></label>
      <p className="hint">The repository needs a Dockerfile at its root.</p>
      <div className="row">
        <div className="field"><span>Environment</span><EnvPicker value={form.environment} onChange={(v) => setForm({ ...form, environment: v })} /></div>
        <div className="field"><span>Replicas</span><Stepper value={form.replicas} min={1} max={5} onChange={(v) => setForm({ ...form, replicas: v })} /></div>
        <label>App port<input type="number" min="1" max="65535" value={form.appPort} onChange={set('appPort')} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Starting…' : 'Deploy'}</button>
    </form>
  );
}

// ---------------- Pipeline / logs / AI (shared with detail view) ----------------

function Pipeline({ dep }) {
  return (
    <ol className="pipeline" aria-label="Deployment progress">
      {PIPELINE.map((s, i) => (
        <li key={s.key} className={`step step-${stepState(dep, i)}`}>
          <span className="dot" />
          <span className="step-label">{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

function LogView({ logs }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [logs]);
  const lines = (logs || '').split('\n').slice(-800);
  const cls = (l) => (/^### STAGE|^PLAY \[|^TASK \[/.test(l) ? 'l-stage' : /ERROR|FAILED|fatal:/.test(l) ? 'l-err' : /^APP_URL=|successfully rolled out|Login Succeeded/.test(l) ? 'l-ok' : '');
  return <pre className="logs" ref={ref} tabIndex={0}>{logs ? lines.map((l, i) => <span key={i} className={cls(l)}>{l || ' '}</span>) : 'Waiting for output…'}</pre>;
}

function ActionHistory({ id }) {
  const [actions, setActions] = useState(null);
  useEffect(() => { api.actions(id).then(setActions).catch(() => setActions([])); }, [id]);
  if (!actions || actions.length === 0) return null;
  return (
    <section className="panel">
      <h3>Action history</h3>
      <ul className="action-history">
        {actions.map((a, i) => <li key={i}><span>{a.detail}</span><time>{a.created_at}</time></li>)}
      </ul>
    </section>
  );
}

function AiPanel({ dep, isAdmin, onChanged }) {
  const [advice, setAdvice] = useState(null);
  const [explanation, setExplanation] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  async function run(kind, fn) {
    setError(''); setBusy(kind);
    try { await fn(); } catch (e) { setError(e.message); }
    setBusy('');
  }
  const getAdvice = () => run('advice', async () => setAdvice(await api.advice(dep.id)));
  const explain = () => run('explain', async () => setExplanation((await api.explain(dep.id)).explanation));
  const apply = (action) => run('apply', async () => {
    await api.apply(dep.id, action);
    setAdvice({ ...advice, actions: advice.actions.filter((a) => a !== action) });
    onChanged();
  });

  return (
    <section className="panel ai">
      <details>
        <summary><Icon n="spark" s={16} /> Optional AI assistant (Gemini)</summary>
      <div className="row buttons">
        <button onClick={getAdvice} disabled={!!busy || dep.status !== 'deployed'}>{busy === 'advice' ? 'Analyzing…' : 'Suggest cost savings'}</button>
        {dep.status === 'failed' && <button onClick={explain} disabled={!!busy}>{busy === 'explain' ? 'Reading logs…' : 'Explain this failure'}</button>}
      </div>
      {dep.status === 'simulated' && <p className="hint">AI recommendations and actions are unavailable for simulated deployments.</p>}
      {dep.status !== 'deployed' && dep.status !== 'failed' && dep.status !== 'simulated' && <p className="hint">Cost advice is available once the app is live.</p>}
      {!isAdmin && <p className="hint">Sign in as an admin to apply suggested changes.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {explanation && <p className="ai-text">{explanation}</p>}
      {advice && (
        <div>
          <p className="ai-text">{advice.summary}</p>
          {advice.actions.map((a, i) => (
            <div className="action" key={i}>
              <span>Set replicas to <strong>{a.replicas}</strong><br /><small>{a.reason}</small></span>
              {isAdmin && <button className="primary" onClick={() => setConfirm(a)} disabled={!!busy}>Apply</button>}
            </div>
          ))}
          {advice.actions.length === 0 && <p className="hint">No changes suggested.</p>}
        </div>
      )}
      </details>
      {confirm && (
        <Modal title="Apply this change?" onClose={() => setConfirm(null)} actions={<><button onClick={() => setConfirm(null)}>Cancel</button><button className="primary" onClick={() => { const a = confirm; setConfirm(null); apply(a); }}>Apply</button></>}>
          <p>Set <b>{dep.name}</b> to <b>{confirm.replicas}</b> replica{confirm.replicas === 1 ? '' : 's'}.</p>
          <p className="hint">{confirm.reason}</p>
        </Modal>
      )}
    </section>
  );
}

function Detail({ id, isAdmin, onChanged }) {
  const [dep, setDep] = useState(null);
  const [loadError, setLoadError] = useState('');
  const load = () => api.get(id).then((value) => { setDep(value); setLoadError(''); }).catch((error) => setLoadError(error.message));
  useEffect(() => { setDep(null); setLoadError(''); load(); }, [id]);
  useEffect(() => {
    if (dep && !ACTIVE.includes(dep.status)) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [id, dep?.status]);

  if (!dep) return (
    <div className="panel" role="status">
      {loadError ? <>{loadError} <button type="button" onClick={load}>Retry</button></> : <><div className="skeleton" /><div className="skeleton short" /><div className="skeleton" /></>}
    </div>
  );
  return (
    <div className="detail">
      <header className="panel head">
        <div>
          <h2>{dep.name}</h2>
          <p className="meta">{dep.environment} · {dep.replicas} replica{dep.replicas > 1 ? 's' : ''} · {dep.repo_url.replace('https://', '')}
            {dep.template && <> · {dep.template}</>}</p>
        </div>
        <Status status={dep.status} />
      </header>
      <section className="panel">
        <Pipeline dep={dep} />
        {dep.status === 'simulated' && <p className="hint">Simulation only — no cloud resources or application were deployed.</p>}
        {dep.app_url && dep.status === 'deployed' && <p className="live">Your app is running at <a href={dep.app_url} target="_blank" rel="noreferrer">{dep.app_url}</a></p>}
      </section>
      <section className="panel"><h3>Logs</h3><LogView logs={dep.logs} /></section>
      <ActionHistory id={dep.id} />
      <AiPanel dep={dep} isAdmin={isAdmin} onChanged={() => { load(); onChanged(); }} />
    </div>
  );
}

// ---------------- History tab: full searchable/filterable deployment log ----------------

function History({ onOpen }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ status: '', environment: '', q: '' });
  const load = () => {
    const active = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    api.list(active).then((data) => { setRows(data); setError(''); }).catch((err) => setError(err.message));
  };
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [filters]);

  return (
    <div className="panel history">
      <h2>Deployment history</h2>
      <div className="row filters">
        <input placeholder="Search by name…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">Any status</option>
          {Object.keys(STATUS_TEXT).map((s) => <option key={s} value={s}>{STATUS_TEXT[s]}</option>)}
        </select>
        <select value={filters.environment} onChange={(e) => setFilters({ ...filters, environment: e.target.value })}>
          <option value="">Any environment</option>
          <option value="dev">dev</option><option value="staging">staging</option><option value="prod">prod</option>
        </select>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {rows.length === 0 && !error && <p className="hint">No deployments match these filters.</p>}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="history-table">
            <thead><tr><th>Name</th><th>Environment</th><th>Status</th><th>Replicas</th><th>Started</th><th>Finished</th></tr></thead>
            <tbody>
              {rows.map((d, i) => (
                <tr key={d.id} style={{ '--i': Math.min(i, 12) }}>
                  <td><button className="table-link" type="button" onClick={() => onOpen(d.id)}>{d.name}</button></td><td>{d.environment}</td><td><Status status={d.status} /></td>
                  <td>{d.replicas}</td><td>{d.created_at}</td><td>{d.finished_at || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------- App shell ----------------

export default function App() {
  const { session, login, logout } = useSession();
  const [tab, setTab] = useState('overview');
  const [list, setList] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selected, setSelected] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [toasts, push] = useToasts();
  const prev = useRef({});

  useEffect(() => {
    const expire = () => logout();
    window.addEventListener('autodeployers:session-expired', expire);
    return () => window.removeEventListener('autodeployers:session-expired', expire);
  }, []);

  const refresh = () => api.list().then((l) => { setList(l); setLoaded(true); }).catch(() => {});
  useEffect(() => {
    for (const d of list) {
      const o = prev.current[d.id];
      if (o && o !== d.status) { if (d.status === 'deployed') push(`${d.name} is live`, 'good'); else if (d.status === 'failed') push(`${d.name} failed`, 'bad'); }
      prev.current[d.id] = d.status;
    }
  }, [list]);
  useEffect(() => {
    if (!session) return;
    api.templates().then(setTemplates).catch(() => {});
    refresh();
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [session]);

  if (!session) return <Login onLogin={login} />;
  const isAdmin = session.role === 'admin';

  const count = (f) => list.filter(f).length;
  const NAV = [['overview', 'Overview', 'grid'], ['deploy', 'Deploy', 'upload'], ['history', 'History', 'clock']];
  const TITLE = { overview: 'Command center', deploy: 'Deploy', history: 'Deployment history' };

  return (
    <div className={`app ${collapsed ? 'collapsed' : ''}`}>
      <div className="ambient" aria-hidden="true"><i /><i /></div>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark" aria-hidden="true">A</span><b>AutoDeployers</b></div>
        <nav>
          {NAV.map(([k, label, icon]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}><Icon n={icon} /><span>{label}</span></button>
          ))}
        </nav>
        <div className="side-foot">
          <span className="who"><b>{session.username}</b> · {session.role}</span>
          <button onClick={logout}>Sign out</button>
          <button className="ghost" onClick={() => setCollapsed(!collapsed)} aria-label="Collapse sidebar">{collapsed ? '\u00BB' : '\u00AB'}</button>
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          <div><h1>{TITLE[tab]}</h1><p>Automate infrastructure provisioning and application delivery with Terraform, Ansible, Docker and Kubernetes.</p></div>
          <div className="top-right">
            <span className={`pill ${loaded ? '' : 'off'}`}><i />{loaded ? 'Connected' : 'Connecting…'}</span>
            {isAdmin && <button className="primary" onClick={() => setTab('deploy')}><Icon n="plus" s={16} /> New deployment</button>}
            <span className="avatar" title={`${session.username} · ${session.role}`}>{session.username.slice(0, 2)}</span>
          </div>
        </header>
        <section className="stats">
          {loaded ? <>
            <Stat i={0} tone="indigo" label="Total deployments" value={list.length} />
            <Stat i={1} tone="emerald" label="Live" value={count((d) => d.status === 'deployed')} />
            <Stat i={2} tone="cyan" label="In progress" value={count((d) => ACTIVE.includes(d.status))} />
            <Stat i={3} tone="coral" label="Failed" value={count((d) => d.status === 'failed')} />
          </> : [0, 1, 2, 3].map((i) => <div key={i} className="stat stat-sk"><div className="skeleton" /><div className="skeleton short" /></div>)}
        </section>

        <div className="page" key={tab}>
          {tab === 'overview' && <Overview list={list} loaded={loaded} onOpen={(id) => { setSelected(id); setTab('deploy'); }} />}
          {tab === 'history' && <History onOpen={(id) => { setSelected(id); setTab('deploy'); }} />}
          {tab === 'deploy' && (
            <main className="layout">
              <aside>
                {isAdmin
                  ? <DeployForm templates={templates} onCreated={(dep) => { setSelected(dep.id); refresh(); push('Deployment started', 'info'); }} />
                  : <p className="panel hint">Viewers can watch deployments and logs but can't start new ones. Ask an admin to deploy.</p>}
                <section className="panel">
                  <h2>Deployments</h2>
                  {list.length === 0 && <p className="hint">Nothing deployed yet.</p>}
                  <ul className="list">
                    {list.map((d, n) => (
                      <li key={d.id} style={{ '--i': n }}>
                        <button className={`item ${selected === d.id ? 'selected' : ''}`} onClick={() => setSelected(d.id)}>
                          <span><strong>{d.name}</strong><br /><small>{d.environment} · {d.replicas} replica{d.replicas > 1 ? 's' : ''}</small></span>
                          <Status status={d.status} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              </aside>
              <section>{selected ? <Detail id={selected} isAdmin={isAdmin} onChanged={refresh} /> : <div className="panel empty">Select a deployment to see its progress and logs.</div>}</section>
            </main>
          )}
        </div>
      </div>
      <Toasts items={toasts} />
    </div>
  );
}
