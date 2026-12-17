export type ViewId = "desk" | "agents" | "models" | "mcp" | "skills";

export type HeadId = "cursor" | "hermes" | "opencode" | "openclaw" | "local";

export type Head = {
  id: HeadId;
  name: string;
  mark: string;
  role: string;
  detail: string;
  tone: string;
};

export const heads: Head[] = [
  {
    id: "cursor",
    name: "Cursor Agent",
    mark: "Cu",
    role: "Kod va diff",
    detail: "Fayl, patch va IDE ichidagi agent. Ziyo unga aniq fayl vazifasini beradi.",
    tone: "var(--tone-cursor)",
  },
  {
    id: "hermes",
    name: "Hermes",
    mark: "He",
    role: "Reja va vositalar",
    detail: "Buyruqni qadamlarga bo‘ladi, tool chaqiradi va boshqa boshlarni tartiblaydi.",
    tone: "var(--tone-hermes)",
  },
  {
    id: "opencode",
    name: "OpenCode",
    mark: "Oc",
    role: "Terminal va repo",
    detail: "Loyiha ichida buyruq ishlatadi, test yurgizadi, natijani matnga qaytaradi.",
    tone: "var(--tone-opencode)",
  },
  {
    id: "openclaw",
    name: "OpenClaw",
    mark: "Ow",
    role: "Tashqi dunyo",
    detail: "Brauzer, hujjat va tashqi manbalardan kontekst olib, ichki javobga qo‘shadi.",
    tone: "var(--tone-openclaw)",
  },
  {
    id: "local",
    name: "Ziyo Local",
    mark: "Zi",
    role: "Bepul lokal model",
    detail: "Ollama yoki shunga o‘xshash lokal model. Kalitsiz, mashinangizda ishlaydi.",
    tone: "var(--tone-local)",
  },
];

export const nav: { id: ViewId; label: string; hint: string }[] = [
  { id: "desk", label: "Ish stoli", hint: "Buyruq va boshlar" },
  { id: "agents", label: "Agentlar", hint: "Ziyo Mesh" },
  { id: "models", label: "Modellar", hint: "Kalitlar" },
  { id: "mcp", label: "MCP", hint: "Umumiy shina" },
  { id: "skills", label: "Skilllar", hint: "Pluginlar" },
];

export type Provider = {
  id: string;
  name: string;
  note: string;
  placeholder: string;
};

export const providers: Provider[] = [
  { id: "groq", name: "Groq", note: "Tez bepul qatlam", placeholder: "gsk_..." },
  { id: "gemini", name: "Gemini", note: "Google AI Studio", placeholder: "AIza..." },
  { id: "openrouter", name: "OpenRouter", note: "Ko‘p model, bitta kalit", placeholder: "sk-or-..." },
  { id: "cerebras", name: "Cerebras", note: "Tez ochiq modellar", placeholder: "csk-..." },
  { id: "mistral", name: "Mistral", note: "Yevropa modellari", placeholder: "..." },
  { id: "ollama", name: "Ollama", note: "Lokal manzil, kalit shart emas", placeholder: "http://127.0.0.1:11434" },
];

export type McpServer = {
  id: string;
  name: string;
  use: string;
  on: boolean;
};

export const mcpSeed: McpServer[] = [
  { id: "fs", name: "Fayllar", use: "Loyiha papkasini o‘qish va yozish", on: true },
  { id: "git", name: "GitHub", use: "Issue, PR va diff", on: true },
  { id: "web", name: "Brauzer", use: "Sahifa ochish va tekshirish", on: false },
  { id: "db", name: "Postgres", use: "Sxema va so‘rov", on: false },
];

export type Skill = {
  id: string;
  name: string;
  use: string;
  heads: HeadId[];
  on: boolean;
};

export const skillSeed: Skill[] = [
  { id: "review", name: "Kod tekshiruv", use: "Diffni xavf va uslub bo‘yicha o‘qiydi", heads: ["cursor", "hermes"], on: true },
  { id: "test", name: "Test yozish", use: "O‘zgarishga mos test qo‘shadi", heads: ["cursor", "opencode"], on: true },
  { id: "uz", name: "O‘zbek matn", use: "Javobni sodda o‘zbekcha qiladi", heads: ["hermes", "local"], on: true },
  { id: "ship", name: "Chiqarish", use: "Build va qisqa tekshiruv ro‘yxati", heads: ["opencode", "openclaw"], on: false },
];

export const samples = [
  "Clay uslubidagi bosh sahifani yoz va uch bosh tekshirsin",
  "API kalitlar ombori uchun xavfsiz oqim chiz",
  "MCP orqali GitHub issue ni o‘qi va patch rejasini ber",
];

const laneLines: Record<HeadId, [string, string]> = {
  cursor: ["Fayl xaritasini ochdim.", "O‘zgarishni bitta diff ichida yig‘aman."],
  hermes: ["Buyruqni qadamlarga bo‘ldim.", "Har bir boshga alohida vazifa berdim."],
  opencode: ["Repo va terminaldan kontekst oldim.", "Tekshiruvni navbatga qo‘ydim."],
  openclaw: ["Tashqi manbani ochdim.", "Topilmani ichki boshlar bilan solishtirdim."],
  local: ["Lokal modelda qoralama yozdim.", "Tarmoqsiz ham javob qoldi."],
};

export function scriptFor(prompt: string, ids: HeadId[]) {
  const names = ids.map((id) => heads.find((h) => h.id === id)?.name).filter(Boolean);
  return {
    plan: `${names.length} ta bosh yonadi: ${names.join(", ")}. Har biri o‘z ishini qiladi, Ziyo bitta javobga jamlaydi.`,
    lanes: Object.fromEntries(ids.map((id) => [id, laneLines[id]])) as Partial<Record<HeadId, [string, string]>>,
    merge: `«${prompt}» bo‘yicha demo rejimi ishladi (AI-BASE backend topilmadi). Haqiqiy javob uchun backendni ishga tushiring: AI-BASE/ da ./start.sh, keyin shu yerda buyruq yuboring — javoblar /api/council/stream orqali real modellardan keladi.`,
  };
}
