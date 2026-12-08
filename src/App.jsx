import { consolidar } from "./lista.js";
import { useEffect, useRef, useState } from "react";
import data from "./recetas.json";
import { track, pageview, utm } from "./track.js";

const SUPA = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const AVISO = import.meta.env.VITE_AVISO_URL || "#";
const catName = Object.fromEntries(data.categorias.map((c) => [c.id, c.nombre]));
const bySlug = Object.fromEntries(data.recetas.map((r) => [r.slug, r]));
const TITULO = "Recetario Navideño de Aserrín";
const titulos = Object.fromEntries(data.recetas.map((r) => [r.slug, r.titulo]));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const unirPor = (a = [], b = [], k = (x) => x) => { const m = new Map(); for (const x of [...a, ...b]) m.set(k(x), x); return [...m.values()]; };

function useLocal(key, init) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : init; } catch { return init; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* almacenamiento no disponible */ } }, [key, v]);
  return [v, setV];
}

function useRoute() {
  const get = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [r, setR] = useState(get);
  useEffect(() => {
    const f = () => { setR(get()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return r;
}

export default function App() {
  const route = useRoute();
  const [guardadas, setGuardadas] = useLocal("guardadas", []);
  const [lista, setLista] = useLocal("lista", []);
  const [hechos, setHechos] = useLocal("lista_hechos", []);
  // token: enlace personal de la lista (este celular está conectado y la lista se guarda sola).
  // registro: correo al que se mandó el enlace cuando ya tenía lista (este celular aún no está conectado).
  const [token, setToken] = useLocal("lista_token", null);
  const [registro, setRegistro] = useLocal("registro", null);
  const sincronizada = useRef(false);

  // Trae la lista guardada. "juntar" suma lo que ya había en este celular (al abrir el enlace del correo).
  const traer = async (t, juntar) => {
    try {
      const r = await fetch(`/api/lista?t=${t}`, { cache: "no-store" });
      if (r.status === 404) { setToken(null); return; }
      if (!r.ok) return;
      const d = await r.json();
      setLista((l) => (juntar ? unirPor(d.lista, l, (x) => x.id) : d.lista));
      setHechos((h) => (juntar ? unirPor(d.hechos, h) : d.hechos));
      setGuardadas((g) => (juntar ? unirPor(d.guardadas, g) : d.guardadas));
      sincronizada.current = true;
    } catch { /* sin conexión: se intenta la próxima vez que abra */ }
  };

  const ctx = { guardadas, setGuardadas, lista, setLista, hechos, setHechos, token, setToken, registro, setRegistro, sincronizada };
  useEffect(() => {
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone;
    if (standalone && !sessionStorage.getItem("app_abierta")) {
      try { sessionStorage.setItem("app_abierta", "1"); } catch {}
      track("abre_como_app", {});
    }
    const alInstalar = () => track("app_instalada", {});
    window.addEventListener("appinstalled", alInstalar);
    return () => window.removeEventListener("appinstalled", alInstalar);
  }, []);
  const key = route.join("/");
  const receta = route[0] === "receta" ? bySlug[route[1]] : null;
  const abriendo = route[0] === "l";

  // Al abrir la app con la lista ya conectada, se trae la versión más reciente.
  useEffect(() => { if (token && route[0] !== "l") traer(token, false); }, []);

  // Enlace del correo (#/l/<enlace>): conecta este celular a la lista y la abre.
  useEffect(() => {
    if (!abriendo) return;
    const t = route[1];
    if (!UUID.test(t || "")) { location.replace("#/"); return; }
    sincronizada.current = false;
    setToken(t);
    setRegistro(null);
    track("abrir_lista_correo", {});
    traer(t, true).finally(() => location.replace("#/mi-lista"));
  }, [key]);

  // Cada cambio en la lista se guarda solo.
  useEffect(() => {
    if (!token || !sincronizada.current) return;
    const id = setTimeout(() => {
      fetch("/api/lista", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ t: token, lista, hechos, guardadas }),
        keepalive: true,
      }).catch(() => {});
    }, 700);
    return () => clearTimeout(id);
  }, [token, lista, hechos, guardadas]);

  useEffect(() => {
    document.title = receta ? `${receta.titulo} | ${TITULO}` : route[0] === "mi-lista" ? `Mi lista | ${TITULO}` : TITULO;
    pageview("/" + key, document.title);
  }, [key]);

  return (
    <>
      <header className="barra">
        {receta || route[0] === "mi-lista" ? <a className="marca" href="#/">Recetario Navideño</a> : <span />}
        <a href="#/mi-lista">Mi lista</a>
      </header>
      <main>
        {abriendo ? <div className="wrap"><p className="invita">Abriendo tu lista…</p></div>
          : receta ? <Receta r={receta} {...ctx} /> : route[0] === "mi-lista" ? <MiLista {...ctx} /> : <Inicio {...ctx} />}
      </main>
      <footer className="pie">Edición Navidad 2026 de Aserrín</footer>
    </>
  );
}

// Fotos de los botones de recetas. Para agregar una, sube la imagen a /public y añade su slug aquí.
const FOTOS = {
  "dip-navideno-queso-tocino": "/foto-dip-navideno-queso-tocino.webp",
  "sandwichon-navideno": "/foto-sandwichon-navideno.webp",
  "crema-de-queso-con-uvas": "/foto-crema-de-queso-con-uvas.webp",
  "espagueti-al-cilantro": "/foto-espagueti-al-cilantro.webp",
  "pierna-de-navidad": "/foto-pierna-de-navidad.webp",
  "pavo-relleno": "/foto-pavo-relleno.webp",
  "relleno-de-pavo": "/foto-relleno-de-pavo.webp",
  "galletas-de-mantequilla": "/foto-galletas-de-mantequilla.webp",
  "manzanas-rellenas": "/foto-manzanas-rellenas.webp",
};

function Inicio(ctx) {
  return (
    <>
      <section className="portada">
        <h1 className="solo-lector">Recetario Navideño de Aserrín</h1>
        <img src="/portada.webp" width="1180" height="1172" alt="Recetario Navideño by Aserrín" fetchpriority="high" />
      </section>
      <div className="wrap inicio">
        <Suscripcion {...ctx} origen="inicio" arriba />
        {data.categorias.map((c) => (
          <section key={c.id}>
            <h2 className="cat">{c.nombre}</h2>
            <ul className="sin recetas">
              {data.recetas.filter((r) => r.categoria === c.id).map((r) => (
                <li key={r.slug}>
                  <a className={"pastilla" + (FOTOS[r.slug] ? " con-foto" : "")} href={`#/receta/${r.slug}`}>
                    {FOTOS[r.slug] && <img src={FOTOS[r.slug]} width="200" height="200" alt="" loading="lazy" />}
                    <span>{r.titulo}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <img className="acebo" src="/acebo.png" width="150" height="83" alt="" />
        <PideReceta origen="inicio" />
      </div>
    </>
  );
}

function Receta(props) {
  const { r, guardadas, setGuardadas, lista, setLista } = props;
  const [aviso, setAviso] = useState("");
  useEffect(() => { track("ver_receta", { receta: r.slug, categoria: r.categoria }, "ViewContent"); }, [r.slug]);

  const flash = (m) => { setAviso(m); setTimeout(() => setAviso(""), 2500); };
  const guardada = guardadas.includes(r.slug);
  const items = r.ingredientes.flatMap((g, gi) =>
    g.items.map((t, i) => ({ id: `${r.slug}:${gi}:${i}`, slug: r.slug, texto: t, hecho: false })));

  const guardar = () => {
    setGuardadas(guardada ? guardadas.filter((s) => s !== r.slug) : [...guardadas, r.slug]);
    if (!guardada) track("guardar_receta", { receta: r.slug }, "AddToWishlist");
  };
  const agregar = () => {
    const ya = new Set(lista.map((x) => x.id));
    setLista([...lista, ...items.filter((x) => !ya.has(x.id))]);
    track("agregar_lista", { receta: r.slug });
    flash("Ingredientes agregados a tu lista");
  };
  const compartir = async () => {
    const url = `${location.origin}${location.pathname}?utm_source=compartido&utm_medium=receta#/receta/${r.slug}`;
    try {
      if (navigator.share) await navigator.share({ title: r.titulo, text: `${r.titulo}, del Recetario Navideño de Aserrín`, url });
      else { await navigator.clipboard.writeText(url); flash("Enlace copiado"); }
      track("compartir", { receta: r.slug });
    } catch { /* compartir cancelado: no se cuenta */ }
  };

  return (
    <div className="wrap">
      <a className="volver" href="#/">Todas las recetas</a>
      <article className="card hoja">
        <span className="cinta">{catName[r.categoria]}</span>
        <h1>{r.titulo}</h1>
        {r.subtitulo && <p className="sub">{r.subtitulo}</p>}
        <div className="acciones">
          <button className={"btn sec" + (guardada ? " on" : "")} onClick={guardar} aria-pressed={guardada}>
            {guardada ? "Receta guardada" : "Guardar receta"}
          </button>
          <button className="btn sec" onClick={compartir}>Compartir</button>
        </div>
        <h2>Ingredientes</h2>
        {r.ingredientes.map((g, i) => (
          <div key={i}>
            {g.grupo && <h3>{g.grupo}</h3>}
            <ul>{g.items.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        ))}
        <button className="btn" onClick={agregar}>Agregar ingredientes a mi lista</button>
        <h2>Preparación</h2>
        <ol>{r.pasos.map((p) => <li key={p}>{p}</li>)}</ol>
        {r.notas.map((n) => <aside className="nota" key={n}><strong>Nota</strong><p>{n}</p></aside>)}
        {r.relacionadas.length > 0 && (
          <p>Va bien con: {r.relacionadas.map((s) => <a key={s} href={`#/receta/${s}`}>{bySlug[s].titulo}</a>)}</p>
        )}
      </article>
      <Suscripcion {...props} origen={r.slug} />
      <PideReceta origen={r.slug} />
      <p role="status" className={"toast" + (aviso ? " ver" : "")}>{aviso}</p>
    </div>
  );
}

function MiLista(props) {
  const { guardadas, lista, setLista, hechos, setHechos } = props;
  const pasillos = consolidar(lista.filter((x) => bySlug[x.slug]), titulos);
  const marcar = (c) => setHechos(hechos.includes(c) ? hechos.filter((h) => h !== c) : [...hechos, c]);
  const vaciar = () => { setLista([]); setHechos([]); };
  return (
    <div className="wrap">
      <h1 className="tit">Mi lista</h1>
      <section className="card">
        <h2>Recetas guardadas</h2>
        {guardadas.length ? (
          <ul className="sin">{guardadas.filter((s) => bySlug[s]).map((s) => <li key={s}><a href={`#/receta/${s}`}>{bySlug[s].titulo}</a></li>)}</ul>
        ) : <p>Aún no guardas ninguna. Abre una receta y toca Guardar receta.</p>}
      </section>
      <section className="card">
        <h2>Lista de compras</h2>
        {pasillos.length ? pasillos.map((p) => (
          <div key={p.nombre}>
            <h3>{p.nombre}</h3>
            <ul className="sin">
              {p.items.map((x) => (
                <li key={x.clave}>
                  <label className={hechos.includes(x.clave) ? "hecho" : ""}>
                    <input type="checkbox" checked={hechos.includes(x.clave)} onChange={() => marcar(x.clave)} />
                    <span><strong>{x.nombre}</strong>{x.detalle && <> · {x.detalle}</>}
                      <small className="para">Para: {x.recetas.join(", ")}</small></span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )) : <p>Tu lista está vacía. En cada receta toca Agregar ingredientes a mi lista.</p>}
        {lista.length > 0 && <button className="btn sec" onClick={vaciar}>Vaciar lista</button>}
      </section>
      <Suscripcion {...props} origen="mi-lista" />
    </div>
  );
}

const TIPOS = ["Entradas", "Sopas y cremas", "Platos fuertes", "Postres", "Desayunos", "Comidas de diario", "Rápidas", "Económicas", "Para niños", "Saludables", "Para fiestas", "Bebidas"];

function PideReceta({ origen }) {
  const [tipos, setTipos] = useState([]);
  const [txt, setTxt] = useState("");
  const [msg, setMsg] = useState("");
  const [listo, setListo] = useState(false);
  if (listo) return <section className="card caja"><h2>¡Gracias!</h2><p>Leemos todas las ideas. Las que más se repitan serán las próximas recetas.</p></section>;

  const alterna = (t) => setTipos(tipos.includes(t) ? tipos.filter((x) => x !== t) : [...tipos, t]);
  const enviar = async (e) => {
    e.preventDefault();
    const mensaje = txt.trim();
    if (!tipos.length && !mensaje) return setMsg("Elige un tipo de receta o cuéntanos cuál quieres.");
    if (!SUPA || !KEY) return setMsg("Falta conectar Supabase. Revisa el README.");
    let contacto = null;
    try { contacto = localStorage.getItem("contacto"); } catch {}
    setMsg("Enviando…");
    try {
      const res = await fetch(`${SUPA}/rest/v1/peticiones_recetas`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}), Prefer: "return=minimal" },
        body: JSON.stringify({ tipos, mensaje: mensaje || null, contacto, edicion: data.edicion, origen }),
      });
      if (res.ok) { track("pedir_receta", { origen, tipos: tipos.join(",") }); setListo(true); }
      else setMsg("No pudimos guardar tu idea. Intenta de nuevo.");
    } catch { setMsg("No pudimos guardar tu idea. Revisa tu conexión e intenta de nuevo."); }
  };

  return (
    <section className="card caja">
      <h2>¿Qué receta quieres ver?</h2>
      <p className="invita">Cuéntanos qué te gustaría cocinar, en Navidad o en cualquier época del año.</p>
      <form onSubmit={enviar} noValidate>
        <fieldset className="tipos">
          <legend>Elige todas las que quieras</legend>
          {TIPOS.map((t) => (
            <label key={t} className={"ficha" + (tipos.includes(t) ? " on" : "")}>
              <input type="checkbox" checked={tipos.includes(t)} onChange={() => alterna(t)} /> {t}
            </label>
          ))}
        </fieldset>
        <label htmlFor="idea">¿Alguna receta en especial? (opcional)</label>
        <textarea id="idea" rows="3" maxLength="500" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Ej. un postre sin horno para cumpleaños" />
        <button className="btn" type="submit">Enviar mi idea</button>
        <p role="status" className="msg">{msg}</p>
      </form>
    </section>
  );
}

function Suscripcion({ origen, arriba, lista, hechos, guardadas, token, setToken, registro, setRegistro, sincronizada }) {
  const [c, setC] = useState("");
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const clase = "card caja" + (arriba ? " arriba" : "");

  if (token) return (
    <section className={clase + " listo"}>
      <h2 className={arriba ? "llamado" : ""}>Tu lista se guarda sola ✓</h2>
      <p>Te la mandamos a tu correo. Ábrela desde ahí en el súper o en cualquier celular: siempre verás la versión más reciente. {arriba && <a href="#/mi-lista">Ver mi lista</a>}</p>
    </section>
  );
  if (registro) return (
    <section className={clase + " listo"}>
      <h2 className={arriba ? "llamado" : ""}>Revisa tu correo</h2>
      <p>Te mandamos el enlace de tu lista a <strong>{registro}</strong>. Ábrelo desde ahí para que se guarde sola. Si no lo ves, busca en Promociones o Spam.</p>
    </section>
  );

  const enviar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const v = c.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return setMsg("Revisa tu correo, parece que le falta algo.");
    setEnviando(true);
    setMsg("Enviando…");
    try {
      const pasillos = consolidar(lista.filter((x) => bySlug[x.slug]), titulos)
        .map((p) => ({ nombre: p.nombre, items: p.items.map((i) => ({ nombre: i.nombre, detalle: i.detalle })) }));
      const res = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ correo: v, lista, hechos, guardadas, pasillos, origen, edicion: data.edicion, utm: utm() }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(d.error === "correo" ? "Revisa tu correo, parece que le falta algo."
          : d.error === "envio" ? "No pudimos mandar el correo. Intenta de nuevo en unos minutos."
          : "No pudimos guardar tu lista. Intenta de nuevo.");
        return;
      }
      track("suscribirse", { origen }, "Lead");
      try { localStorage.setItem("contacto", v); } catch {}
      if (d.token) { sincronizada.current = true; setToken(d.token); }
      else setRegistro(v);
    } catch {
      setMsg("No pudimos guardar tu lista. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className={clase}>
      {arriba ? <>
        <h2 className="llamado">Arma tu menú y te mandamos tu lista de compras al correo</h2>
        <p className="apoyo">Se actualiza sola cada vez que agregas una receta. La abres en el súper desde tu correo.</p>
      </> : <p className="invita">¿Te mandamos tu lista de compras al correo? Se actualiza sola y la tienes a la mano en el súper.</p>}
      <form onSubmit={enviar} noValidate>
        <label htmlFor={"contacto-" + origen} className="solo-lector">Tu correo</label>
        <div className="fila">
          <input id={"contacto-" + origen} type="email" placeholder="tucorreo@ejemplo.com" value={c} onChange={(e) => setC(e.target.value)} autoComplete="email" inputMode="email" />
          <button className="btn" type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Mandármela"}</button>
        </div>
        <p className="aviso">Al registrarte aceptas el <a href={AVISO} target="_blank" rel="noreferrer">aviso de privacidad</a>.</p>
        <p role="status" className="msg">{enviando ? "" : msg}</p>
      </form>
    </section>
  );
}
