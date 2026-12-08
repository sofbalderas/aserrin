// GET  /api/lista?t=<enlace>  — devuelve la lista guardada.
// POST /api/lista {t, lista, hechos, guardadas} — la actualiza (la app la manda sola cada vez que cambia).
import { db, limpiar, UUID } from "./_lib.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const token = String((req.method === "GET" ? req.query?.t : req.body?.t) || "");
  if (!UUID.test(token)) return res.status(400).json({ error: "enlace" });
  try {
    if (req.method === "GET") {
      const r = await db(`listas?token=eq.${token}&select=lista,hechos,guardadas`);
      if (!r.ok) throw new Error(`leer ${r.status}: ${JSON.stringify(r.data)}`);
      if (!r.data?.length) return res.status(404).json({ error: "no existe" });
      return res.status(200).json(r.data[0]);
    }
    if (req.method === "POST") {
      const r = await db(`listas?token=eq.${token}&select=token`, {
        method: "PATCH",
        prefer: "return=representation",
        body: { ...limpiar(req.body), actualizado: new Date().toISOString() },
      });
      if (!r.ok) throw new Error(`guardar ${r.status}: ${JSON.stringify(r.data)}`);
      if (!r.data?.length) return res.status(404).json({ error: "no existe" });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "metodo" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "servidor" });
  }
}
