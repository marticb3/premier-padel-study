// IA opcional per als xats: si l'usuari posa la seva clau de l'API d'Anthropic (Opcions), Claude respon en el rol del jugador.
// La clau es guarda només en aquest dispositiu (localStorage) i només s'envia a api.anthropic.com.
const KEY = "spt_ai_key";
export const MODEL = "claude-haiku-5-5";
export function getKey() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
export function setKey(k) { try { k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY); } catch (e) {} }
export const hasKey = () => !!getKey();

export async function aiReply(context, msgs, text) {
  const key = getKey(); if (!key) throw new Error("no key");
  const system = `${context}
Respon com a aquest jugador en un xat de mòbil: 1–3 frases curtes, naturals, amb algun emoji si encaixa. Fes servir el mateix idioma en què t'escriu l'usuari (per defecte, català). No surtis mai del personatge ni parlis de ser una IA.
Retorna NOMÉS un objecte JSON, sense text abans ni després:
{"reply": "el teu missatge", "intent": "loyalty|money|ambition|release|insult|accept|reject|question|greet|other", "persuasion": número entre -1 i 1}
"persuasion" mesura quant t'ha convençut l'últim missatge de l'usuari (de quedar-te amb ell o de jugar amb ell): positiu si et convenç, negatiu si et molesta. "release" vol dir que l'usuari et deixa marxar.`;
  const conv = [];
  const push = (role, content) => { const last = conv[conv.length - 1]; if (last && last.role === role) last.content += "\n" + content; else conv.push({ role, content }); };
  push("user", "(Comença la conversa al xat.)");
  for (const m of msgs.slice(-20)) push(m.me ? "user" : "assistant", m.text);
  push("user", text);
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
    body: JSON.stringify({ model: MODEL, max_tokens: 300, system, messages: conv }),
  });
  if (!res.ok) throw new Error("API " + res.status);
  const data = await res.json();
  const out = (data.content || []).map(c => c.text || "").join("");
  const m = out.match(/\{[\s\S]*\}/); if (!m) throw new Error("format");
  const j = JSON.parse(m[0]);
  if (!j.reply) throw new Error("format");
  return { reply: String(j.reply).slice(0, 600), intent: j.intent || "other", persuasion: Math.max(-1, Math.min(1, +j.persuasion || 0)) };
}
