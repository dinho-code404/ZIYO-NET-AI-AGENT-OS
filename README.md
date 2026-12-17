# ZIYO NET · AI AGENT OS

Bitta buyruq, bir nechta bosh: Cursor / Hermes / OpenCode / OpenClaw / Ziyo Local
"boshlari" bitta stol atrofida. Bu — **`~/AI-BASE` backendiga ulangan** React
frontend: kalitlar, modellar, MCP va skilllar bitta real backenddan keladi,
kengash javoblari SSE stream orqali token-token oqib keladi.

## Ishga tushirish

```bash
# 1) Backend (AI-BASE) — terminal 1
cd ~/AI-BASE && ./start.sh          # http://127.0.0.1:8765

# 2) Frontend — terminal 2
cd ~/Projects/ZIYO-NET-AI-AGENT-OS
npm install
npm run dev                          # http://127.0.0.1:5173
```

Backend manzili boshqacha bo'lsa: `VITE_AIBASE_URL=http://127.0.0.1:8766 npm run dev`.

## Qanday ishlaydi

- **Ish stoli** — buyruq yuborilsa `POST /api/council/stream` (AI-BASE) chaqiriladi:
  `plan` hodisasi modellarni e'lon qiladi, har modelning javobi `response_token`
  orqali jonli qo'shiladi, oxirida `synthesis_token` — kengash yakuni.
  "MCP toollar bilan" belgisi qo'yilsa, har bir model faol MCP server toollaridan
  foydalana oladi (`tools: true` → backenddagi haqiqiy tool loop, javobda qadamlar soni chiqadi).
- **Modellar** — provayderlar va kalit holati `/api/models` dan; kiritilgan kalit
  "Omborni saqlash" bilan `/api/keys` ga yoziladi (AES-GCM, `~/.ai-base-os`),
  saqlanganda backend provayderdan kalitni tekshiradi va modellarni yoqadi.
- **MCP / Skilllar** — `/api/mcp`, `/api/skills` dan real ro'yxat; yoqish/o'chirish backendga yoziladi.
- **Agentlar** — `/api/agents` holati (CLI o'rnatilganmi / ichki agent tayyor mi).

## Demo rejimi

Backend topilmasa interfeys **Demo rejimi** deb aniq belgilaydi va buyruqlarga
brauzer ichidagi `scriptFor()` skripti bilan javob beradi — bu soxta/animatsion
rejim, haqiqiy model chaqiruvi emas. Backend ulansa demo avtomatik o'chadi.

## Buyruqlar

```bash
npm run dev      # dev server (127.0.0.1:5173)
npm run build    # tsc --noEmit && vite build
npm run preview  # production buildni ko'rish
```
