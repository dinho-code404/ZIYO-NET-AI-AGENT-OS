import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  heads,
  mcpSeed,
  nav,
  providers as demoProviders,
  samples,
  scriptFor,
  skillSeed,
  type HeadId,
  type McpServer,
  type Provider,
  type Skill,
  type ViewId,
} from "./data";
import {
  api,
  councilStream,
  type BackendAgent,
  type BackendProvider,
} from "./api";

type Phase = "idle" | "plan" | "heads" | "merge" | "done";

type Lane = {
  id: HeadId;
  lines: string[];
  shown: number;
};

type Turn = {
  id: number;
  prompt: string;
  plan: string;
  lanes: Lane[];
  merge: string;
};

const phases: { id: Exclude<Phase, "idle">; label: string }[] = [
  { id: "plan", label: "Reja" },
  { id: "heads", label: "Boshlar" },
  { id: "merge", label: "Jamlanma" },
  { id: "done", label: "Javob" },
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function loadKeys(): Record<string, string> {
  try {
    const raw = localStorage.getItem("ziyo-keys");
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function App() {
  const [view, setView] = useState<ViewId>("desk");
  const [active, setActive] = useState<HeadId[]>(["cursor", "hermes", "opencode"]);
  const [mcp, setMcp] = useState(mcpSeed);
  const [skills, setSkills] = useState(skillSeed);
  const [keys, setKeys] = useState<Record<string, string>>(loadKeys);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const [useTools, setUseTools] = useState(false);
  // --- real AI-BASE backend state (null = tekshiruv kutilyapti) ---
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [backendNote, setBackendNote] = useState("Backend tekshirilmoqda…");
  const [remoteProviders, setRemoteProviders] = useState<BackendProvider[]>([]);
  const [remoteMcp, setRemoteMcp] = useState<McpServer[] | null>(null);
  const [remoteSkills, setRemoteSkills] = useState<Skill[] | null>(null);
  const [remoteAgents, setRemoteAgents] = useState<BackendAgent[]>([]);
  const [backendKeys, setBackendKeys] = useState<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // AI-BASE backendga ulanish (server/main.py). Ulanmasa — demo rejimi.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const st = await api.status();
        if (cancelled) return;
        const [models, mcp, skills, agents, keys] = await Promise.all([
          api.models(),
          api.mcp(),
          api.skills(),
          api.agents(),
          api.keys(),
        ]);
        if (cancelled) return;
        setBackendOnline(true);
        setBackendNote(`Backend ulangan · ${st.keysCount ?? 0} kalit · ${st.modelsReady ?? 0} model tayyor`);
        setRemoteProviders(models.providers);
        setRemoteMcp(mcp.servers.map((s) => ({ id: s.id, name: s.name, use: s.desc, on: s.on })));
        setRemoteSkills(skills.skills.map((s) => ({ id: s.id, name: s.name, use: s.desc, heads: [], on: s.on })));
        setRemoteAgents(agents.agents);
        setBackendKeys(keys.keys.map((k) => k.name));
      } catch {
        if (cancelled) return;
        setBackendOnline(false);
        setBackendNote("Demo rejimi — backend yo‘q (AI-BASE server/main.py ni ishga tushiring)");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    localStorage.setItem("ziyo-keys", JSON.stringify(keys));
  }, [keys]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [turns, phase]);

  const activeHeads = useMemo(
    () => heads.filter((head) => active.includes(head.id)),
    [active],
  );

  function toggleHead(id: HeadId) {
    setActive((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  // Backend ma'lumoti bo'lsa — real, bo'lmasa demo seedlar.
  const effectiveProviders: Provider[] =
    backendOnline && remoteProviders.length > 0
      ? remoteProviders.map((p) => ({
          id: p.id,
          name: p.name,
          note: p.ready ? "Tayyor — haqiqiy API" : p.keySet ? "Kalit bor, server javob bermayapti" : "Kalit kerak",
          placeholder: p.models[0]?.apiName ?? "...",
        }))
      : demoProviders;
  const effectiveMcp: McpServer[] = remoteMcp ?? mcp;
  const effectiveSkills: Skill[] = remoteSkills ?? skills;

  async function toggleMcp(server: McpServer) {
    if (backendOnline && remoteMcp) {
      try {
        await api.toggleMcp(server.id, !server.on);
        setRemoteMcp((current) => (current ?? []).map((s) => (s.id === server.id ? { ...s, on: !s.on } : s)));
      } catch (e) {
        setBackendNote(`MCP: ${e instanceof Error ? e.message : String(e)}`);
      }
      return;
    }
    setMcp((current) => current.map((item) => (item.id === server.id ? { ...item, on: !item.on } : item)));
  }

  async function toggleSkill(skill: Skill) {
    if (backendOnline && remoteSkills) {
      try {
        await api.toggleSkill(skill.id, !skill.on);
        setRemoteSkills((current) => (current ?? []).map((s) => (s.id === skill.id ? { ...s, on: !s.on } : s)));
      } catch (e) {
        setBackendNote(`Skill: ${e instanceof Error ? e.message : String(e)}`);
      }
      return;
    }
    setSkills((current) => current.map((item) => (item.id === skill.id ? { ...item, on: !item.on } : item)));
  }

  async function saveKeys() {
    if (!backendOnline) {
      setSavedAt(new Date().toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" }));
      return;
    }
    const envName: Record<string, string> = {
      google: "GOOGLE_API_KEY", groq: "GROQ_API_KEY", openrouter: "OPENROUTER_API_KEY",
      cerebras: "CEREBRAS_API_KEY", mistral: "MISTRAL_API_KEY",
      github: "GITHUB_TOKEN", together: "TOGETHER_API_KEY",
    };
    let saved = 0;
    const errors: string[] = [];
    for (const [pid, value] of Object.entries(keys)) {
      const v = (value || "").trim();
      if (!v) continue;
      const backendId = pid === "gemini" ? "google" : pid;
      if (backendId === "ollama") continue; // Ollama kalitsiz — lokal server
      try {
        await api.saveKey(backendId, envName[backendId] ?? `${backendId.toUpperCase()}_API_KEY`, v);
        saved += 1;
      } catch (e) {
        errors.push(`${backendId}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (saved > 0) {
      try { setBackendKeys((await api.keys()).keys.map((k) => k.name)); } catch { /* ignore */ }
    }
    setSavedAt(
      saved > 0
        ? `Backendga saqlandi · ${saved} kalit${errors.length ? ` · xato: ${errors[0]}` : ""}`
        : errors[0] ?? "Saqlanadigan kalit kiritilmadi",
    );
  }

  function providerName(id: string) {
    return remoteProviders.find((p) => p.id === id)?.name ?? id;
  }

  // Backend yo'q bo'lganda ishlaydigan demo skript (aniq "Demo" deb belgilangan).
  async function runDemo(text: string) {
    const script = scriptFor(text, active);
    const turnId = Date.now();
    setDraft("");
    setBusy(true);
    setPhase("plan");
    setTurns((current) => [
      ...current,
      {
        id: turnId,
        prompt: text,
        plan: "",
        lanes: active.map((id) => ({
          id,
          lines: script.lanes[id] ?? [],
          shown: 0,
        })),
        merge: "",
      },
    ]);

    await wait(420);
    if (!alive.current) return;
    setTurns((current) =>
      current.map((turn) => (turn.id === turnId ? { ...turn, plan: `Demo rejimi · ${script.plan}` } : turn)),
    );
    setPhase("heads");

    for (let step = 1; step <= 2; step += 1) {
      await wait(360);
      if (!alive.current) return;
      setTurns((current) =>
        current.map((turn) =>
          turn.id === turnId
            ? { ...turn, lanes: turn.lanes.map((lane) => ({ ...lane, shown: step })) }
            : turn,
        ),
      );
    }

    await wait(380);
    if (!alive.current) return;
    setPhase("merge");
    await wait(460);
    if (!alive.current) return;
    setTurns((current) =>
      current.map((turn) => (turn.id === turnId ? { ...turn, merge: script.merge } : turn)),
    );
    setPhase("done");
    setBusy(false);
  }

  // Haqiqiy: AI-BASE /api/council/stream (SSE) — tokenlar jonli oqadi.
  async function run(prompt: string) {
    const text = prompt.trim();
    if (!text || busy || active.length === 0) return;
    if (backendOnline === false) {
      await runDemo(text);
      return;
    }
    const turnId = Date.now();
    setDraft("");
    setBusy(true);
    setPhase("plan");
    setTurns((current) => [
      ...current,
      {
        id: turnId,
        prompt: text,
        plan: "Modellar tanlanmoqda…",
        lanes: active.map((id) => ({ id, lines: ["ulanmoqda…"], shown: 1 })),
        merge: "",
      },
    ]);
    const patch = (fn: (turn: Turn) => Turn) =>
      setTurns((current) => current.map((turn) => (turn.id === turnId ? fn(turn) : turn)));
    let sawPlan = false;
    try {
      await councilStream(text, useTools, (ev) => {
        if (!alive.current) return;
        if (ev.name === "plan") {
          sawPlan = true;
          setPhase("heads");
          const names = ev.data.models.map((m) => `${providerName(m.provider)} / ${m.model}`).join(", ");
          patch((turn) => ({
            ...turn,
            plan: `${ev.data.models.length} ta real model${ev.data.autoPicked ? " (avtomatik tanlandi)" : ""}: ${names}${ev.data.tools ? " · MCP tools yoqiq" : ""}`,
            lanes: ev.data.models.map((m, i) => ({
              id: active[i % active.length] ?? "hermes",
              lines: [`${providerName(m.provider)} · ${m.model}`],
              shown: 1,
            })),
          }));
        } else if (ev.name === "response_token") {
          patch((turn) => ({
            ...turn,
            lanes: turn.lanes.map((lane, i) =>
              i === ev.data.index
                ? { ...lane, lines: [lane.lines[0] ?? "", (lane.lines[1] ?? "") + (ev.data.text || "")], shown: 2 }
                : lane,
            ),
          }));
        } else if (ev.name === "response_done") {
          patch((turn) => ({
            ...turn,
            lanes: turn.lanes.map((lane, i) =>
              i === ev.data.index
                ? {
                    ...lane,
                    lines: [
                      lane.lines[0] ?? `${ev.data.providerName} · ${ev.data.model}`,
                      lane.lines[1] ?? ev.data.text ?? "",
                      `${ev.data.latency_ms} ms${ev.data.steps ? ` · ${ev.data.steps} tool qadam` : ""}`,
                    ],
                    shown: 99,
                  }
                : lane,
            ),
          }));
        } else if (ev.name === "response_error") {
          patch((turn) => ({
            ...turn,
            lanes: turn.lanes.map((lane, i) =>
              i === ev.data.index
                ? { ...lane, lines: [...lane.lines, ev.data.response.text], shown: 99 }
                : lane,
            ),
          }));
        } else if (ev.name === "synthesis_start") {
          setPhase("merge");
        } else if (ev.name === "synthesis_token") {
          setPhase("merge");
          patch((turn) => ({ ...turn, merge: turn.merge + (ev.data.text || "") }));
        } else if (ev.name === "synthesis_error") {
          patch((turn) => ({ ...turn, merge: `${turn.merge}\nJamlanmadi: ${ev.data.error}` }));
        } else if (ev.name === "done") {
          setPhase("done");
        }
      });
      if (!sawPlan) {
        patch((turn) => ({ ...turn, merge: "Backend bo'sh javob qaytardi. AI-BASE da model/kalit borligini tekshiring." }));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      patch((turn) => ({
        ...turn,
        plan: turn.plan || "Backendga ulanib bo'lmadi",
        merge: `Xato: ${msg}\nAI-BASE backendni ishga tushiring (./start.sh), Modellar bo'limida kalit qo'shing, keyin qayta urinib ko'ring.`,
      }));
      setPhase("done");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stage">
      <div className="orb orb-a" />
      <div className="orb orb-b" />
      <div className="orb orb-c" />
      <main className="shell">
        <aside className="rail">
          <div className="mark">
            <span>Zi</span>
          </div>
          <nav>
            {nav.map((item) => (
              <button
                key={item.id}
                className={view === item.id ? "nav on" : "nav"}
                onClick={() => setView(item.id)}
                type="button"
              >
                <strong>{item.label}</strong>
                <small>{item.hint}</small>
              </button>
            ))}
          </nav>
          <p className="rail-foot">
            {backendOnline === null ? "Backend tekshirilmoqda…" : backendOnline ? `● ${backendNote}` : `○ ${backendNote}`}
          </p>
        </aside>

        {view === "desk" && (
          <section className="desk">
            <header className="top">
              <div>
                <p className="eyebrow">ZIYO NET · AI AGENT OS</p>
                <h1>Bitta buyruq, bir nechta bosh.</h1>
              </div>
              <ol className="cycle">
                {phases.map((item) => (
                  <li key={item.id} className={phaseRank(phase) >= phaseRank(item.id) ? "lit" : ""}>
                    {item.label}
                  </li>
                ))}
              </ol>
            </header>

            <div className="work">
              <div className="thread" ref={scroller}>
                {turns.length === 0 && (
                  <div className="hero">
                    <p className="eyebrow">Vibecoder uyi</p>
                    <h2>Cursor, Hermes, OpenCode va OpenClaw bitta stol ustida.</h2>
                    <p>
                      Ziyo buyruqni bo‘lib, tanlangan boshlarga beradi. Kalit, MCP va skill hammasi uchun umumiy.
                      Bir bosh yaxshi. Uch bosh tezroq va aniqroq.
                    </p>
                    <div className="chips">
                      {samples.map((sample) => (
                        <button key={sample} type="button" onClick={() => run(sample)}>
                          {sample}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {turns.map((turn) => (
                  <article key={turn.id} className="turn">
                    <p className="you">{turn.prompt}</p>
                    {turn.plan && <p className="plan">{turn.plan}</p>}
                    <div className="lanes">
                      {turn.lanes.map((lane, laneIdx) => {
                        const head = heads.find((item) => item.id === lane.id);
                        return (
                          <div key={`${lane.id}-${laneIdx}`} className="lane" style={{ "--tone": head?.tone } as CSSProperties}>
                            <header>
                              <b>{head?.mark}</b>
                              <span>{head?.name}</span>
                            </header>
                            {lane.lines.slice(0, lane.shown).map((line, lineIdx) => (
                              <p key={`${lineIdx}-${line.slice(0, 24)}`} className={lineIdx === 0 ? "lane-meta" : undefined}>{line}</p>
                            ))}
                            {lane.shown === 0 && <p className="wait">kutyapti…</p>}
                          </div>
                        );
                      })}
                    </div>
                    {turn.merge && (
                      <div className="merge">
                        <span>Ziyo jamlanmasi</span>
                        <p>{turn.merge}</p>
                      </div>
                    )}
                  </article>
                ))}
              </div>

              <aside className="swarm">
                <div className="swarm-head">
                  <h2>Boshlar</h2>
                  <p>{active.length} ta yoniq</p>
                </div>
                {heads.map((head) => {
                  const on = active.includes(head.id);
                  return (
                    <button
                      key={head.id}
                      type="button"
                      className={on ? "head on" : "head"}
                      onClick={() => toggleHead(head.id)}
                    >
                      <i style={{ background: head.tone }}>{head.mark}</i>
                      <span>
                        <strong>{head.name}</strong>
                        <small>{head.role}</small>
                      </span>
                    </button>
                  );
                })}
              </aside>
            </div>

            <label className="tools-toggle">
              <input
                type="checkbox"
                checked={useTools}
                onChange={(e) => setUseTools(e.target.checked)}
              />
              MCP toollar bilan ishlatish (faol MCP serverlar har bir modelga tool sifatida beriladi)
            </label>
            <form
              className="composer"
              onSubmit={(event) => {
                event.preventDefault();
                void run(draft);
              }}
            >
              <textarea
                value={draft}
                placeholder="Buyruq yozing. Ziyo uni yoniq boshlarga bo‘ladi."
                rows={2}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void run(draft);
                  }
                }}
              />
              <button type="submit" disabled={busy || active.length === 0 || !draft.trim()}>
                {busy ? "Ishlayapti" : "Yuborish"}
              </button>
            </form>
          </section>
        )}

        {view === "agents" && (
          <section className="page">
            <header className="top">
              <div>
                <p className="eyebrow">Ziyo Mesh</p>
                <h1>Har bir agent — alohida adapter.</h1>
              </div>
            </header>
            <p className="lede">
              Siz bitta joyda yozasiz. Ziyo kalitni, MCPni va skillni umumiy saqlaydi, ishni esa mos dasturni o‘ziga beradi.
              Cursor kod yozadi, Hermes reja tuzadi, OpenCode terminalda tekshiradi, OpenClaw tashqaridan kontekst olib keladi.
            </p>
            <div className="mesh">
              <div className="mesh-core">Bitta buyruq</div>
              <div className="mesh-row">
                {heads.map((head) => (
                  <div key={head.id} className="mesh-node">
                    <b style={{ background: head.tone }}>{head.mark}</b>
                    <strong>{head.name}</strong>
                    <span>{head.role}</span>
                  </div>
                ))}
              </div>
              <div className="mesh-shared">
                <span>Umumiy kalitlar</span>
                <span>MCP shina</span>
                <span>Skill va plugin</span>
              </div>
            </div>
            <div className="cards">
              {heads.map((head) => (
                <article key={head.id} className="card">
                  <i style={{ background: head.tone }}>{head.mark}</i>
                  <h2>{head.name}</h2>
                  <p>{head.detail}</p>
                </article>
              ))}
            </div>
            {backendOnline && remoteAgents.length > 0 && (
              <>
                <h2 style={{ marginTop: 18 }}>Backenddagi agentlar holati</h2>
                <div className="list">
                  {remoteAgents.map((a) => (
                    <div key={a.id} className="row on" style={{ cursor: "default" }}>
                      <span>
                        <strong>{a.id}</strong>
                        <small>
                          {a.installed
                            ? `CLI tayyor · ${a.version ?? a.path ?? ""}`
                            : a.ready
                              ? "Ichki agent tayyor (model + MCP)"
                              : a.install ?? "CLI yo‘q"}
                        </small>
                      </span>
                      <em>{a.installed ? "o‘rnatilgan" : a.ready ? "tayyor" : "yo‘q"}</em>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {view === "models" && (
          <section className="page">
            <header className="top">
              <div>
                <p className="eyebrow">Modellar</p>
                <h1>Kalitlar shu yerda yashaydi.</h1>
              </div>
            </header>
            <p className="lede">
              {backendOnline
                ? "Kalitlar AI-BASE backend omboriga (AES-GCM, ~/.ai-base-os) saqlanadi va saqlanganda provayder API si orqali tekshiriladi. Modellar avtomatik yoqiladi."
                : "Bepul qatlamlar bitta omborda. Backend yo‘q — kalit faqat shu brauzerda saqlanadi (demo). AI-BASE ni ishga tushirsangiz kalitlar backend omboriga yoziladi."}
            </p>
            <div className="cards keys">
              {effectiveProviders.map((provider) => (
                <label key={provider.id} className="card">
                  <div className="card-row">
                    <h2>{provider.name}</h2>
                    <em>{keys[provider.id] ? "saqlangan" : "bo‘sh"}</em>
                  </div>
                  <p>{provider.note}</p>
                  <input
                    type={provider.id === "ollama" ? "text" : "password"}
                    autoComplete="off"
                    placeholder={provider.placeholder}
                    value={keys[provider.id] ?? ""}
                    onChange={(event) =>
                      setKeys((current) => ({ ...current, [provider.id]: event.target.value }))
                    }
                  />
                </label>
              ))}
            </div>
            <button
              className="save"
              type="button"
              onClick={() => void saveKeys()}
            >
              {savedAt ? savedAt : "Omborni saqlash"}
            </button>
            {backendOnline && backendKeys.length > 0 && (
              <p className="foot-note">Backendda saqlangan kalitlar: {backendKeys.join(", ")}</p>
            )}
          </section>
        )}

        {view === "mcp" && (
          <section className="page">
            <header className="top">
              <div>
                <p className="eyebrow">MCP</p>
                <h1>Bitta shina, hamma boshlar uchun.</h1>
              </div>
            </header>
            <p className="lede">
              Server bir marta ulanadi. Cursor ham, Hermes ham, OpenCode ham shu ro‘yxatdan foydalanadi. Qayta sozlash shart emas.
            </p>
            <div className="list">
              {effectiveMcp.map((server) => (
                <button
                  key={server.id}
                  type="button"
                  className={server.on ? "row on" : "row"}
                  onClick={() => void toggleMcp(server)}
                >
                  <span>
                    <strong>{server.name}</strong>
                    <small>{server.use}</small>
                  </span>
                  <em>{server.on ? "ulangan" : "o‘chiq"}</em>
                </button>
              ))}
            </div>
          </section>
        )}

        {view === "skills" && (
          <section className="page">
            <header className="top">
              <div>
                <p className="eyebrow">Skill va plugin</p>
                <h1>O‘rnatilgan odat, mos boshga boradi.</h1>
              </div>
            </header>
            <p className="lede">
              Skill bir marta yoqiladi. Ziyo uni faqat tushunadigan agentga uzatadi — kod tekshiruvi Cursorga, terminal odatlari OpenCodega.
            </p>
            <div className="list">
              {effectiveSkills.map((skill) => (
                <button
                  key={skill.id}
                  type="button"
                  className={skill.on ? "row on" : "row"}
                  onClick={() => void toggleSkill(skill)}
                >
                  <span>
                    <strong>{skill.name}</strong>
                    <small>{skill.use}</small>
                    <span className="pills">
                      {skill.heads.map((id) => (
                        <i key={id}>{heads.find((head) => head.id === id)?.name}</i>
                      ))}
                    </span>
                  </span>
                  <em>{skill.on ? "yoqiq" : "o‘chiq"}</em>
                </button>
              ))}
            </div>
            <p className="foot-note">
              Hozir ish stolida {activeHeads.length} ta bosh va {effectiveSkills.filter((skill) => skill.on).length} ta skill yoniq.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

function phaseRank(phase: Phase) {
  if (phase === "idle") return 0;
  return phases.findIndex((item) => item.id === phase) + 1;
}
