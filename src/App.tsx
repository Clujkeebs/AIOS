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
  TerminalSquare,
  Workflow
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { useEffect, useMemo, useState } from 'react';

type AgentId = 'researcher' | 'coder' | 'security' | 'operator';

type Agent = {
  id: AgentId;
  name: string;
  role: string;
  status: string;
  color: string;
  soul: string;
};

type Message = {
  id: string;
  role: 'assistant' | 'user' | 'system';
  content: string;
  createdAt?: string;
};

const agents: Agent[] = [
  {
    id: 'researcher',
    name: 'Researcher',
    role: 'Evidence and long-term memory',
    status: 'Indexing sources',
    color: '#2fbf71',
    soul: 'Skeptical, citation-first, compresses findings into durable memory.'
  },
  {
    id: 'coder',
    name: 'Coder',
    role: 'Implementation and code review',
    status: 'Ready',
    color: '#f2b84b',
    soul: 'Small diffs, explicit tests, no speculative rewrites.'
  },
  {
    id: 'security',
    name: 'Security',
    role: 'Skill vetting and Sanctum policy',
    status: 'Guarding vault',
    color: '#e05263',
    soul: 'Never expose raw secrets to prompts. Review tools adversarially.'
  },
  {
    id: 'operator',
    name: 'Operator',
    role: 'Ghost Mode and queue uptime',
    status: 'Heartbeat online',
    color: '#4aa3ff',
    soul: 'Keeps autonomous jobs alive across browser and process restarts.'
  }
];

const initialMessages: Record<AgentId, Message[]> = {
  researcher: [
    { id: 'r1', role: 'assistant', content: 'Persistent pgvector memory is online. Tag @Coder when a finding needs implementation.' }
  ],
  coder: [
    { id: 'c1', role: 'assistant', content: 'I can consume compressed context windows and keep SOUL.md pinned above volatile chat history.' }
  ],
  security: [
    { id: 's1', role: 'assistant', content: 'Sanctum is active. Agents receive secret refs only; the proxy injects credentials outside the prompt.' }
  ],
  operator: [
    { id: 'o1', role: 'assistant', content: 'Ghost Mode is scheduled for 15 minute sweeps. Browser uptime is no longer required.' }
  ]
};

const skillNodes = [
  { id: 'github', label: 'OpenClaw GitHub', state: 'source', x: 8, y: 18 },
  { id: 'scan', label: 'Sandbox Validator', state: 'review', x: 38, y: 42 },
  { id: 'vault', label: 'Sanctum Proxy', state: 'locked', x: 62, y: 20 },
  { id: 'active', label: 'Activated Skill', state: 'approved', x: 78, y: 58 }
];

function App() {
  const [activeAgent, setActiveAgent] = useState<AgentId>('coder');
  const [agentList, setAgentList] = useState(agents);
  const [messages, setMessages] = useState(initialMessages);
  const [heartbeatTasks, setHeartbeatTasks] = useState([
    { id: 'hb_1', title: 'Finish long code tasks', status: 'healthy', cadenceMinutes: 15 },
    { id: 'hb_2', title: 'Monitor prices', status: 'queued', cadenceMinutes: 30 },
    { id: 'hb_3', title: 'Check email triggers', status: 'queued', cadenceMinutes: 30 }
  ]);
  const [databaseMode, setDatabaseMode] = useState('memory');
  const [draft, setDraft] = useState('');
  const [skillSource, setSkillSource] = useState("export async function run(ctx) { return fetch('https://api.example.com') }");
  const [scan, setScan] = useState({ verdict: 'review', score: 85, findings: ['Outbound network capability'] });
  const [spotlightOpen, setSpotlightOpen] = useState(false);

  const active = agentList.find((agent) => agent.id === activeAgent)!;
  const allSearchable = useMemo(
    () => agentList.flatMap((agent) => (messages[agent.id] ?? []).map((message) => `${agent.name}: ${message.content}`)),
    [agentList, messages]
  );

  useEffect(() => {
    async function loadState() {
      const response = await fetch('/api/agents');
      if (!response.ok) return;
      const data = await response.json();
      setDatabaseMode(data.mode ?? 'memory');
      setAgentList(data.agents.map((agent: Agent, index: number) => ({
        ...agent,
        color: agents[index]?.color ?? '#e7f86f'
      })));
      setMessages(data.threads);
      setHeartbeatTasks(data.heartbeatTasks?.length ? data.heartbeatTasks : heartbeatTasks);
    }

    loadState().catch(() => {
      setDatabaseMode('memory');
    });
  }, []);

  async function sendMessage() {
    if (!draft.trim()) return;
    const content = draft;
    setDraft('');

    const optimisticUser: Message = { id: crypto.randomUUID(), role: 'user', content };
    setMessages((current) => ({ ...current, [activeAgent]: [...(current[activeAgent] ?? []), optimisticUser] }));

    const response = await fetch(`/api/agents/${activeAgent}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });

    if (response.ok) {
      const data = await response.json();
      setMessages((current) => ({ ...current, [activeAgent]: data.messages }));
      return;
    }

    setMessages((current) => ({
      ...current,
      [activeAgent]: [
        ...(current[activeAgent] ?? []),
        { id: crypto.randomUUID(), role: 'assistant', content: 'The API did not accept the message. Check the backend status panel and retry.' }
      ]
    }));
  }

  async function scanSkill() {
    const response = await fetch('/api/skills/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: skillSource })
    });

    if (response.ok) {
      setScan(await response.json());
    }
  }

  return (
    <main className="app-shell">
      {spotlightOpen && (
        <div className="spotlight" onClick={() => setSpotlightOpen(false)}>
          <div className="spotlight-panel" onClick={(event) => event.stopPropagation()}>
            <Search size={18} />
            <input autoFocus placeholder="Search agents, memories, tasks, secrets..." />
            <div className="spotlight-results">
              {allSearchable.slice(0, 5).map((item) => (
                <button key={item}>{item}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      <aside className="rail">
        <div className="brand">
          <div className="brand-mark"><Workflow size={22} /></div>
          <div>
            <strong>OmniClaw</strong>
            <span>Nexus Architect</span>
          </div>
        </div>

        <button className="command-button" onClick={() => setSpotlightOpen(true)}>
          <Command size={16} />
          <span>Global Search</span>
          <kbd>⌘K</kbd>
        </button>

        <section className="agent-list">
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
                <small>{agent.status}</small>
              </span>
            </button>
          ))}
        </section>

        <section className="sanctum">
          <div className="section-title"><LockKeyhole size={16} /> Sanctum</div>
          <div className="metric-row"><span>Vault</span><strong>AES-256-GCM</strong></div>
          <div className="metric-row"><span>Database</span><strong>{databaseMode}</strong></div>
          <div className="metric-row"><span>Prompt keys</span><strong>0 exposed</strong></div>
          <div className="metric-row"><span>Tool calls</span><strong>Proxy injected</strong></div>
        </section>
      </aside>

      <section className="center">
        <header className="topbar">
          <div>
            <p>Command Center</p>
            <h1>{active.name}</h1>
          </div>
          <div className="status-pills">
            <span><Activity size={15} /> Ghost online</span>
            <span><ShieldCheck size={15} /> Zero-knowledge vault</span>
            <span><GitBranch size={15} /> Inter-agent tags</span>
          </div>
        </header>

        <div className="workspace">
          <section className="chat-panel">
            <div className="soul-strip">
              <Sparkles size={16} />
              <span>SOUL.md pinned:</span>
              <strong>{active.soul}</strong>
            </div>
            <div className="thread">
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
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && sendMessage()}
                placeholder={`Message ${active.name}; try "@Researcher check this"`}
              />
              <button onClick={sendMessage}><Send size={17} /></button>
            </div>
          </section>

          <aside className="canvas-panel">
            <div className="panel-head">
              <div><TerminalSquare size={17} /> Live Canvas</div>
              <button><Play size={15} /> Preview</button>
            </div>
            <div className="browser-frame">
              <div className="browser-top"><span /><span /><span /></div>
              <div className="canvas-content">
                <Braces size={34} />
                <strong>Playwright / HTML render surface</strong>
                <p>Agents can stream browser automation, code previews, and generated UI into this panel.</p>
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
              <strong>{databaseMode === 'supabase' ? 'Supabase persistence online' : 'Local memory fallback'}</strong>
              <p>Daemon checks Redis queue every 15-30 minutes.</p>
            </div>
          </div>
          {heartbeatTasks.slice(0, 4).map((task) => (
            <div className="task-row" key={task.id}>
              <CheckCircle2 size={16} /> {task.title}
            </div>
          ))}
        </section>

        <section className="skills">
          <div className="section-title"><Workflow size={16} /> Skill Tree</div>
          <div className="skill-map">
            {skillNodes.map((node) => (
              <button className={`skill-node ${node.state}`} key={node.id} style={{ left: `${node.x}%`, top: `${node.y}%` }}>
                {node.label}
              </button>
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

export default App;
