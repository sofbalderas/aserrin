// POST /api/registro — guarda el correo, crea (o junta) su lista y le manda el enlace por correo.
import { db, limpiar, unir, enviarCorreo, correoLista, CORREO } from "./_lib.js";

const t = (x, n = 120) => (typeof x === "string" && x.trim() ? x.slice(0, n) : null);

async function buscar(correo) {
  const r = await db(`listas?contacto=eq.${encodeURIComponent(correo)}&select=token,lista,hechos,guardadas,enviado`);
  if (!r.ok) throw new Error(`leer listas ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data?.[0] || null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "metodo" });
  try {
    const b = req.body || {};
    const correo = String(b.correo || "").trim().toLowerCase();
    if (correo.length > 200 || !CORREO.test(correo)) return res.status(400).json({ error: "correo" });
    const datos = limpiar(b);
    const utm = b.utm || {};

    // 1. Contacto para Aserrín (si ya existía, no se duplica).
    const s = await db("suscriptores?on_conflict=contacto", {
      method: "POST",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: { contacto: correo, tipo: "correo", edicion: t(b.edicion, 60), origen: t(b.origen, 80),
        utm_source: t(utm.utm_source), utm_medium: t(utm.utm_medium), utm_campaign: t(utm.utm_campaign) },
    });
    if (!s.ok) console.error("suscriptores", s.status, s.data);

    // 2. Su lista: nueva, o se junta con la que ya tenía.
    let fila = await buscar(correo);
    let nueva = false;
    if (!fila) {
      const r = await db("listas?select=token,enviado", { method: "POST", prefer: "return=representation", body: { contacto: correo, ...datos } });
      if (r.ok) { fila = r.data[0]; nueva = true; }
      else if (r.status === 409) fila = await buscar(correo); // doble clic: ya se creó
      else throw new Error(`crear lista ${r.status}: ${JSON.stringify(r.data)}`);
    } else {
      const u = await db(`listas?token=eq.${fila.token}`, {
        method: "PATCH",
        prefer: "return=minimal",
        body: {
          lista: unir(fila.lista, datos.lista, (x) => x.id),
          hechos: unir(fila.hechos, datos.hechos),
          guardadas: unir(fila.guardadas, datos.guardadas),
          actualizado: new Date().toISOString(),
        },
      });
      if (!u.ok) throw new Error(`juntar lista ${u.status}: ${JSON.stringify(u.data)}`);
    }

    // 3. Correo con el enlace (no se reenvía si salió hace menos de un minuto).
    const reciente = fila.enviado && Date.now() - new Date(fila.enviado).getTime() < 60_000;
    if (!reciente) {
      const base = (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/$/, "");
      const correoArmado = correoLista({ enlace: `${base}/#/l/${fila.token}`, pasillos: nueva ? b.pasillos : null });
      try {
        await enviarCorreo({ para: correo, ...correoArmado });
      } catch (e) {
        console.error("envio", e);
        return res.status(502).json({ error: "envio" });
      }
      await db(`listas?token=eq.${fila.token}`, { method: "PATCH", prefer: "return=minimal", body: { enviado: new Date().toISOString() } });
    }

    // El enlace solo se entrega aquí si la lista es nueva; si ya existía, solo llega por correo.
    return res.status(200).json({ ok: true, token: nueva ? fila.token : null });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "servidor" });
  }
}
