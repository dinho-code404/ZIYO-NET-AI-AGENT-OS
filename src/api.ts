// AI-BASE backend client (server/main.py, default http://127.0.0.1:8765).
// Override with VITE_AIBASE_URL in the environment.

export const API_BASE: string =
  (import.meta.env.VITE_AIBASE_URL as string | undefined) ?? "http://127.0.0.1:8765";

export type BackendStatus = {
  online: boolean;
  version?: string;
  encryption?: string;
  modelsReady?: number;
  keysCount?: number;
  mcpEnabled?: number;
  features?: string[];
  workspace?: string;
};

export type BackendModel = { id: string; label: string; apiName: string; on: boolean };
export type BackendProvider = {
  id: string;
  name: string;
  type: string;
  local: boolean;
  keySet: boolean;
  ready: boolean;
  models: BackendModel[];
};
export type BackendMcp = { id: string; name: string; desc: string; transport?: string; tools?: number; on: boolean };
export type BackendSkill = { id: string; name: string; desc: string; on: boolean; source?: string };
export type BackendAgent = {
  id: string;
  installed: boolean;
  path?: string | null;
  version?: string | null;
  install?: string;
  builtin?: boolean;
  ready?: boolean;
  enabled?: boolean;
};
export type ModelRef = { provider: string; model: string };

export async function req<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(API_BASE + path, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let j: any = {};
  try { j = await r.json(); } catch { /* empty body */ }
  if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
  return j as T;
}

export const api = {
  status: () => req<BackendStatus>("/api/status"),
  models: () => req<{ providers: BackendProvider[] }>("/api/models"),
  mcp: () => req<{ servers: BackendMcp[] }>("/api/mcp"),
  skills: () => req<{ skills: BackendSkill[] }>("/api/skills"),
  agents: () => req<{ agents: BackendAgent[] }>("/api/agents"),
  keys: () => req<{ keys: { name: string; masked: string }[] }>("/api/keys"),
  saveKey: (provider: string, name: string, value: string) =>
    req<{ ok: boolean; verified?: boolean | null; verifyError?: string }>("/api/keys", "POST", { provider, name, value }),
  toggleMcp: (id: string, on: boolean) => req("/api/mcp/toggle", "POST", { id, on }),
  toggleSkill: (id: string, on: boolean) => req("/api/skills/toggle", "POST", { id, on }),
  council: (prompt: string, tools: boolean) =>
    req<{ responses: any[]; synthesis: any; autoPicked?: boolean }>("/api/council", "POST", {
      prompt, synthesize: true, tools,
    }),
};

export type CouncilEvent =
  | { name: "plan"; data: { models: ModelRef[]; autoPicked?: boolean; tools?: boolean } }
  | { name: "response_token"; data: { index: number; text: string } }
  | {
      name: "response_done";
      data: {
        index: number; provider: string; model: string; modelName: string;
        providerName: string; latency_ms: number; tools?: number; steps?: number; text: string;
      };
    }
  | { name: "response_error"; data: { index: number; response: { text: string; provider?: string; model?: string } } }
  | { name: "synthesis_start"; data: { providerName?: string } }
  | { name: "synthesis_token"; data: { text: string } }
  | { name: "synthesis_done"; data: { latency_ms?: number } }
  | { name: "synthesis_error"; data: { error: string } }
  | { name: "done"; data: { autoPicked?: boolean; tools?: boolean } };

/** POST /api/council/stream — calls onEvent for every SSE event. Rejects with
 * the backend error when the request fails before streaming starts. */
export async function councilStream(
  prompt: string,
  tools: boolean,
  onEvent: (event: CouncilEvent) => void,
): Promise<void> {
  const r = await fetch(API_BASE + "/api/council/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, synthesize: true, tools }),
  });
  if (!r.ok || !r.body) {
    let j: any = {};
    try { j = await r.json(); } catch { /* ignore */ }
    throw new Error(j?.error || `HTTP ${r.status}`);
  }
  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let cut: number;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      let ev = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event: ")) ev = line.slice(7).trim();
        else if (line.startsWith("data: ")) data += line.slice(6);
      }
      if (!data) continue;
      let parsed: any = data;
      try { parsed = JSON.parse(data); } catch { /* keep raw */ }
      onEvent({ name: ev, data: parsed } as CouncilEvent);
    }
  }
}
