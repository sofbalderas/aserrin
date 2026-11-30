import compras from "./compras.json";

export const PASILLOS = ["Frutas y verduras", "Carnes y embutidos", "Lácteos y huevo", "Despensa", "Otros"];
const PLURAL = { pieza: "piezas", rebanada: "rebanadas", cucharada: "cucharadas", cucharadita: "cucharaditas", taza: "tazas", diente: "dientes", lata: "latas", paquete: "paquetes", barra: "barras", pizca: "pizcas", manojo: "manojos", cubito: "cubitos", rama: "ramas", botella: "botellas", cabeza: "cabezas", yema: "yemas" };

function fraccion(n) {
  const ent = Math.floor(n + 1e-9);
  const dec = n - ent;
  const f = { 0.25: "1/4", 0.5: "1/2", 0.75: "3/4" }[Math.round(dec * 100) / 100];
  if (dec < 0.01) return String(ent);
  if (f) return ent ? `${ent} ${f}` : f;
  return String(Math.round(n * 100) / 100);
}
function cantidad(q, u) {
  const n = fraccion(q);
  if (!u || u === "pieza") return n;
  if (["g", "kg", "ml"].includes(u)) return `${n} ${u}`;
  return `${n} ${q > 1 ? PLURAL[u] || u : u}`;
}

// Junta la lista guardada (ingredientes por receta) en una lista de compras por producto.
export function consolidar(lista, titulos) {
  const prod = new Map();
  for (const it of lista) {
    const entradas = compras[it.texto] || [[it.texto, null, null, "Otros"]];
    for (const [p, q, u, pasillo] of entradas) {
      const x = prod.get(p) || { nombre: p, pasillo, sumas: new Map(), alGusto: false, recetas: new Set() };
      if (q == null) x.alGusto = true;
      else x.sumas.set(u || "pieza", (x.sumas.get(u || "pieza") || 0) + q);
      if (titulos[it.slug]) x.recetas.add(titulos[it.slug]);
      prod.set(p, x);
    }
  }
  const out = [...prod.values()].map((x) => {
    const partes = [...x.sumas].map(([u, q]) => cantidad(q, u));
    if (x.alGusto && partes.length) partes.push("al gusto");
    return { clave: x.nombre, nombre: x.nombre, pasillo: x.pasillo, detalle: partes.join(" + ") || (x.alGusto ? "al gusto" : ""), recetas: [...x.recetas] };
  });
  return PASILLOS.map((n) => ({ nombre: n, items: out.filter((i) => i.pasillo === n).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")) })).filter((g) => g.items.length);
}
