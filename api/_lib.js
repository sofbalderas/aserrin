// Utilidades compartidas por las funciones de /api (Vercel no publica archivos que empiezan con "_").
import nodemailer from "nodemailer";

const SUPA = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Llamada a la API REST de Supabase con la llave secreta (solo existe en el servidor).
export async function db(ruta, { method = "GET", body, prefer } = {}) {
  if (!SUPA || !SECRETA) throw new Error("Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en Vercel");
  const headers = { apikey: SECRETA, "Content-Type": "application/json" };
  if (SECRETA.startsWith("eyJ")) headers.Authorization = `Bearer ${SECRETA}`;
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SUPA}/rest/v1/${ruta}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text();
  let data = null;
  try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
  return { ok: r.ok, status: r.status, data };
}

const texto = (x, n = 200) => (typeof x === "string" && x.trim() ? x.slice(0, n) : null);
const arreglo = (a, f, max) => (Array.isArray(a) ? a.slice(0, max).map(f).filter(Boolean) : []);

// Deja pasar solo la forma esperada: lista de ingredientes, palomeados y recetas guardadas.
export function limpiar(b = {}) {
  return {
    lista: arreglo(b.lista, (x) => (x && texto(x.id) && texto(x.slug) && texto(x.texto)
      ? { id: texto(x.id), slug: texto(x.slug), texto: texto(x.texto) } : null), 400),
    hechos: arreglo(b.hechos, (x) => texto(x), 400),
    guardadas: arreglo(b.guardadas, (x) => texto(x, 100), 60),
  };
}

export function unir(a = [], b = [], clave = (x) => x) {
  const m = new Map();
  for (const x of [...a, ...b]) m.set(clave(x), x);
  return [...m.values()];
}

// Envío de correo. Hoy: Gmail con contraseña de aplicación.
// Para pasar al subdominio de Aserrín: agrega RESEND_API_KEY y MAIL_FROM en Vercel y se usa Resend sin tocar código.
export async function enviarCorreo({ para, asunto, html, txt }) {
  const nombre = process.env.MAIL_NOMBRE || "Recetario Navideño de Aserrín";
  const responder = process.env.MAIL_REPLY_TO || undefined;
  if (process.env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `${nombre} <${process.env.MAIL_FROM}>`, to: [para], subject: asunto, html, text: txt, reply_to: responder }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
    return;
  }
  const user = process.env.GMAIL_USER;
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "");
  if (!user || !pass) throw new Error("Falta GMAIL_USER o GMAIL_APP_PASSWORD en Vercel");
  const t = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  await t.sendMail({ from: `"${nombre}" <${user}>`, to: para, subject: asunto, html, text: txt, replyTo: responder });
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Correo con el enlace a la lista. "pasillos" (opcional) es una foto de la lista de hoy para tenerla aunque no haya señal.
export function correoLista({ enlace, pasillos }) {
  const grupos = arreglo(pasillos, (p) => {
    const items = arreglo(p?.items, (i) => (texto(i?.nombre) ? { nombre: texto(i.nombre), detalle: texto(i.detalle) } : null), 200);
    return texto(p?.nombre) && items.length ? { nombre: texto(p.nombre), items } : null;
  }, 10);

  const listaHtml = grupos.length
    ? `<p style="margin:24px 0 4px;font-weight:600;color:#7d5f17">Así va tu lista hoy:</p>` + grupos.map((g) =>
      `<p style="margin:16px 0 4px;font-weight:600">${esc(g.nombre)}</p><ul style="margin:0;padding-left:20px">` +
      g.items.map((i) => `<li>${esc(i.nombre)}${i.detalle ? ` · ${esc(i.detalle)}` : ""}</li>`).join("") + "</ul>").join("")
    : `<p>Tu lista todavía está vacía. Abre una receta y toca <strong>Agregar ingredientes a mi lista</strong>: se guarda sola en este enlace.</p>`;

  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1d2433">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
  <div style="background:#1f2c3e;color:#f1dc9a;border-radius:16px 16px 0 0;padding:20px 24px;font-size:20px">Recetario Navideño de Aserrín 🎄</div>
  <div style="background:#fff;border-radius:0 0 16px 16px;padding:24px;line-height:1.6">
    <p style="margin-top:0">¡Hola!</p>
    <p>Aquí está tu lista de compras para Navidad. <strong>Guarda este correo</strong>: el botón siempre abre tu lista más reciente, aunque agregues o quites recetas, desde cualquier celular.</p>
    <p style="text-align:center;margin:28px 0"><a href="${esc(enlace)}" style="display:inline-block;background:#1f2c3e;color:#f1dc9a;text-decoration:none;padding:14px 28px;border-radius:999px;font-weight:600">Abrir mi lista</a></p>
    ${listaHtml}
    <p style="margin-top:28px;font-size:13px;color:#5b6679">Recibiste este correo porque pediste tu lista en el Recetario Navideño de Aserrín.</p>
  </div>
</div></body></html>`;

  const txt = [
    "¡Hola!",
    "Aquí está tu lista de compras para Navidad. Guarda este correo: este enlace siempre abre tu lista más reciente.",
    enlace,
    ...grupos.flatMap((g) => ["", g.nombre, ...g.items.map((i) => `- ${i.nombre}${i.detalle ? ` · ${i.detalle}` : ""}`)]),
  ].join("\n");

  return { asunto: "Tu lista de compras para Navidad 🎄", html, txt };
}
