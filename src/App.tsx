import {
  Activity,
  Bot,
  Braces,
  CheckCircle2,
  Command,
  GitBranch,
  KeyRound,
  LockKeyhole,
  MessageSquare,
  Play,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SquareActivity,
  TerminalSquare,
  Workflow
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { useEffect, useMemo, useState } from 'react';

type AgentId = string;

type Agent = {
  id: AgentId;
  name: string;
  role: string;
  status: 'idle' | 'running' | 'error' | 'paused' | string;
  color: string;
  soul: string;
  freeMode?: boolean;
  modelProvider?: string;
  modelName?: string;
  lastHeartbeatAt?: string | null;
};

type Message = {
  id: string;
  role: 'assistant' | 'user' | 'system' | 'tool';
  content: string;
  createdAt?: string;
};

type HeartbeatTask = {
  id: string;
  agentId?: string;
  title: string;
  status: string;
  cadenceMinutes: number;
  nextRun?: string;
};

type TelemetryEvent = {
  id: string;
  agentId?: string;
  level: string;
  message: string;
  createdAt?: string;
};

type Health = {
  ok: boolean;
  database: string;
  queue: string;
  ghostMode: string;
};

const agentColors = ['#2fbf71', '#f2b84b', '#e05263', '#4aa3ff', '#e7f86f', '#b892ff'];

function colorizeAgents(agents: Agent[]) {
  return agents.map((agent, index) => ({ ...agent, color: agentColors[index % agentColors.length] }));
}

function CommandCenter() {
  const [activeAgent, setActiveAgent] = useState<AgentId>('');
  const [agentList, setAgentList] = useState<Agent[]>([]);
  const [messages, setMessages] = useState<Record<AgentId, Message[]>>({});
  const [heartbeatTasks, setHeartbeatTasks] = useState<HeartbeatTask[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryEvent[]>([]);
  const [health, setHealth] = useState<Health>({ ok: false, database: 'checking', queue: 'checking', ghostMode: 'checking' });
  const [setupError, setSetupError] = useState('');
  const [draft, setDraft] = useState('');
  const [skillSource, setSkillSource] = useState("export async function run(ctx) { return fetch('https://api.example.com') }");
  const [scan, setScan] = useState({ verdict: 'review', score: 85, findings: ['Outbound network capability'] });
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [newAgent, setNewAgent] = useState({ name: '', role: '', soul: '', freeMode: true });

  const active = agentList.find((agent) => agent.id === activeAgent);
  const activeTelemetry = telemetry.filter((event) => !activeAgent || event.agentId === activeAgent).slice(0, 16);
  const allSearchable = useMemo(
    () => agentList.flatMap((agent) => (messages[agent.id] ?? []).map((message) => `${agent.name}: ${message.content}`)),
    [agentList, messages]
  );

  async function refreshState() {
    const [healthResponse, stateResponse] = await Promise.all([fetch('/api/health'), fetch('/api/agents')]);
    if (healthResponse.ok) setHealth(await healthResponse.json());
    if (!stateResponse.ok) {
      const error = await stateResponse.json().catch(() => ({ error: 'Unable to load Supabase state' }));
      setSetupError(error.error);
      return;
    }

    const data = await stateResponse.json();
    const nextAgents = colorizeAgents(data.agents ?? []);
    setAgentList(nextAgents);
    setMessages(data.threads ?? {});
    setHeartbeatTasks(data.heartbeatTasks ?? []);
    setTelemetry(data.telemetry ?? []);
    setSetupError('');
    setActiveAgent((current) => current || nextAgents[0]?.id || '');
  }

  useEffect(() => {
    refreshState().catch(() => setSetupError('Unable to reach the backend API.'));
    const timer = window.setInterval(() => {
      refreshState().catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  async function sendMessage() {
    if (!active || !draft.trim()) return;
    const content = draft;
    setDraft('');
    setMessages((current) => ({
      ...current,
      [active.id]: [...(current[active.id] ?? []), { id: crypto.randomUUID(), role: 'user', content }]
    }));

    const response = await fetch(`/api/agents/${active.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unable to queue message' }));
      setSetupError(error.error);
    }
    await refreshState();
  }

  async function createAgent() {
    if (!newAgent.name.trim() || !newAgent.soul.trim()) return;
    const response = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newAgent)
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unable to create agent' }));
      setSetupError(error.error);
      return;
    }
    setNewAgent({ name: '', role: '', soul: '', freeMode: true });
    await refreshState();
  }

  async function scanSkill() {
    const response = await fetch('/api/skills/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: skillSource })
    });
    if (response.ok) setScan(await response.json());
  }

  return (
    <main className="app-shell">
      {spotlightOpen && (
        <div className="spotlight" onClick={() => setSpotlightOpen(false)}>
          <div className="spotlight-panel" onClick={(event) => event.stopPropagation()}>
            <Search size={18} />
            <input autoFocus placeholder="Search real messages and telemetry..." />
            <div className="spotlight-results">
              {allSearchable.length === 0 && <button>No indexed data yet</button>}
              {allSearchable.slice(0, 6).map((item) => <button key={item}>{item}</button>)}
            </div>
          </div>
        </div>
      )}

      <aside className="rail">
        <div className="brand">
          <div className="brand-mark"><Workflow size={22} /></div>
          <div>
            <strong>OmniClaw</strong>
            <span>Agentic OS</span>
          </div>
        </div>

        <button className="command-button" onClick={() => setSpotlightOpen(true)}>
          <Command size={16} />
          <span>Global Search</span>
          <kbd>⌘K</kbd>
        </button>

        <section className="agent-list">
          {agentList.length === 0 && <div className="empty-mini">No agents in Supabase.</div>}
          {agentList.map((agent) => (
            <button
              className={agent.id === activeAgent ? 'agent-card active' : 'agent-card'}
              key={agent.id}
              onClick={() => setActiveAgent(agent.id)}
              style={{ '--agent-color': agent.color } as CSSProperties}
            >
              <Bot size={18} />
              <span>
                <strong>{agent.name}</strong>
                <small><i className={`status-dot ${agent.status}`} /> {agent.status}</small>
              </span>
            </button>
          ))}
        </section>

        <section className="new-agent">
          <div className="section-title"><Bot size={16} /> Create Agent</div>
          <input placeholder="Name" value={newAgent.name} onChange={(event) => setNewAgent({ ...newAgent, name: event.target.value })} />
          <input placeholder="Role" value={newAgent.role} onChange={(event) => setNewAgent({ ...newAgent, role: event.target.value })} />
          <textarea placeholder="SOUL.md core instructions" value={newAgent.soul} onChange={(event) => setNewAgent({ ...newAgent, soul: event.target.value })} />
          <label className="toggle-row">
            <input type="checkbox" checked={newAgent.freeMode} onChange={(event) => setNewAgent({ ...newAgent, freeMode: event.target.checked })} />
            Free Mode via Ollama
          </label>
          <button className="scan-button" onClick={createAgent}>Create</button>
        </section>

        <section className="sanctum">
          <div className="section-title"><LockKeyhole size={16} /> Sanctum</div>
          <div className="metric-row"><span>Vault</span><strong>AES-256-GCM</strong></div>
          <div className="metric-row"><span>Database</span><strong>{health.database}</strong></div>
          <div className="metric-row"><span>Queue</span><strong>{health.queue}</strong></div>
          <div className="metric-row"><span>Prompt keys</span><strong>0 exposed</strong></div>
        </section>
      </aside>

      <section className="center">
        <header className="topbar">
          <div>
            <p>Command Center</p>
            <h1>{active?.name ?? 'No Agent Selected'}</h1>
          </div>
          <div className="status-pills">
            <span><Activity size={15} /> {health.ghostMode}</span>
            <span><ShieldCheck size={15} /> Zero-knowledge vault</span>
            <span><GitBranch size={15} /> BullMQ workers</span>
          </div>
        </header>

        {setupError && <div className="setup-banner">{setupError}</div>}

        <div className="workspace">
          <section className="chat-panel">
            <div className="soul-strip">
              <Sparkles size={16} />
              <span>SOUL.md pinned:</span>
              <strong>{active?.soul ?? 'Create an agent to define its mission.'}</strong>
            </div>
            <div className="thread">
              {!active && <div className="empty-state">No fake data is rendered. Connect Supabase and create a real agent.</div>}
              {(messages[activeAgent] ?? []).map((message) => (
                <article className={`message ${message.role}`} key={message.id}>
                  <MessageSquare size={15} />
                  <p>{message.content}</p>
                </article>
              ))}
            </div>
            <div className="composer">
              <input
                value={draft}
                disabled={!active}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && sendMessage()}
                placeholder={active ? `Queue work for ${active.name}` : 'Create an agent first'}
              />
              <button onClick={sendMessage} disabled={!active}><Send size={17} /></button>
            </div>
          </section>

          <aside className="canvas-panel">
            <div className="panel-head">
              <div><TerminalSquare size={17} /> Live Canvas</div>
              <button><Play size={15} /> Worker</button>
            </div>
            <div className="browser-frame">
              <div className="browser-top"><span /><span /><span /></div>
              <div className="canvas-content">
                <Braces size={34} />
                <strong>Playwright Stealth Runtime</strong>
                <p>Browser screenshots and navigation traces are written by workers into telemetry.</p>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <aside className="rightbar">
        <section className="daemon">
          <div className="section-title"><Activity size={16} /> Ghost Mode</div>
          <div className="heartbeat">
            <span />
            <div>
              <strong>{health.ok ? 'Production execution ready' : 'Setup required'}</strong>
              <p>Redis workers check Supabase heartbeat tasks every 15 minutes.</p>
            </div>
          </div>
          {heartbeatTasks.length === 0 && <div className="empty-mini">No heartbeat tasks found.</div>}
          {heartbeatTasks.slice(0, 4).map((task) => (
            <div className="task-row" key={task.id}>
              <CheckCircle2 size={16} /> {task.title}
            </div>
          ))}
        </section>

        <section className="telemetry">
          <div className="section-title"><SquareActivity size={16} /> Live Telemetry</div>
          <div className="telemetry-log">
            {activeTelemetry.length === 0 && <div className="empty-mini">No telemetry has been recorded.</div>}
            {activeTelemetry.map((event) => (
              <div className={`telemetry-row ${event.level}`} key={event.id}>
                <strong>{event.level}</strong>
                <span>{event.message}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="validator">
          <div className="section-title"><ShieldAlert size={16} /> Sandbox Validator</div>
          <textarea value={skillSource} onChange={(event) => setSkillSource(event.target.value)} />
          <button className="scan-button" onClick={scanSkill}><KeyRound size={16} /> Scan Skill</button>
          <div className={`scan-result ${scan.verdict}`}>
            <strong>{scan.verdict.toUpperCase()} · {scan.score}/100</strong>
            {scan.findings.map((finding) => <span key={finding}>{finding}</span>)}
          </div>
        </section>
      </aside>
    </main>
  );
}

function LandingPage() {
  return (
    <main className="landing-shell">
      <nav className="landing-nav">
        <div className="brand compact">
          <div className="brand-mark"><Workflow size={22} /></div>
          <div>
            <strong>AIOS</strong>
            <span>Local Agentic OS</span>
          </div>
        </div>
        <div className="landing-actions">
          <a href="https://github.com/Clujkeebs/AIOS">GitHub</a>
          <a href="/app" className="primary-link">Open App</a>
        </div>
      </nav>

      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow">Runs on your device. Controlled from the web.</p>
          <h1>AIOS turns your computer into a persistent multi-agent command center.</h1>
          <p>
            A local-first evolution of OpenClaw: background workers, secure credential injection,
            Supabase memory, Redis queues, Playwright automation, and a high-density dashboard.
          </p>
          <div className="hero-buttons">
            <a href="/app" className="primary-link large">Launch Dashboard</a>
            <a href="https://github.com/Clujkeebs/AIOS" className="secondary-link large">View Source</a>
          </div>
        </div>
        <div className="hero-terminal">
          <div className="terminal-top"><span /><span /><span /></div>
          <pre>{`$ npm run api:dev
API online on :8787
Supabase required: true
Redis queue required: true

$ npm run worker:dev
BullMQ worker online
heartbeat every 15m
device tools: local only

$ npm run dev
dashboard: /app`}</pre>
        </div>
      </section>

      <section className="landing-grid">
        <article>
          <Activity size={22} />
          <strong>24/7 worker runtime</strong>
          <p>Agents run in Redis/BullMQ workers, not the browser tab. Heartbeats continue on a daemon host.</p>
        </article>
        <article>
          <LockKeyhole size={22} />
          <strong>Secure vault</strong>
          <p>API keys are AES-256-GCM encrypted and injected only at backend transport time.</p>
        </article>
        <article>
          <Sparkles size={22} />
          <strong>Stable memory</strong>
          <p>Every turn rebuilds context from SOUL.md, compressed thread history, and pgvector-ready memories.</p>
        </article>
        <article>
          <TerminalSquare size={22} />
          <strong>Device access</strong>
          <p>Local-only tools can use Playwright, workspace files, and approved commands from your machine.</p>
        </article>
      </section>

      <section className="landing-setup">
        <h2>Production shape</h2>
        <div className="setup-steps">
          <span>1. Run Supabase SQL</span>
          <span>2. Add Redis</span>
          <span>3. Start local worker</span>
          <span>4. Use /app as the command center</span>
        </div>
      </section>
    </main>
  );
}

function App() {
  return window.location.pathname.startsWith('/app') ? <CommandCenter /> : <LandingPage />;
}

export default App;
