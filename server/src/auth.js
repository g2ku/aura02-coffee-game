// Проверка подписи Telegram.WebApp.initData (HMAC-SHA256 по токену бота).
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
const enc = new TextEncoder();

async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}
const hex = (buf) => [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");

export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signInitData(fields, botToken) {
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join("\n");
  const secret = await hmac(enc.encode("WebAppData"), botToken);
  return hex(await hmac(secret, check));
}

// Возвращает { user, chat, startParam } или null, если подпись неверна / данные старше maxAge секунд
export async function verifyInitData(initData, botToken, now, maxAge = 86400) {
  if (typeof initData !== "string" || !initData || initData.length > 4096 || !botToken) return null;
  const fields = Object.fromEntries(new URLSearchParams(initData));
  const { hash, ...rest } = fields;
  if (!hash || !safeEqual(hash, await signInitData(rest, botToken))) return null;
  const age = now - Number(rest.auth_date);
  if (!(age <= maxAge && age >= -300)) return null;
  let user;
  try { user = JSON.parse(rest.user); } catch (_) { return null; }
  if (!Number.isSafeInteger(user?.id) || user.id <= 0) return null;
  return { user, chat: rest.chat_instance || "", startParam: rest.start_param || "" };
}
