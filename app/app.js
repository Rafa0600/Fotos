"use strict";
/* Fotos — pantalla de la app. Acá NO hay claves ni datos: todo lo da el servidor mikra-fotos con la sesión iniciada.
   Tienda Nube es una tercera "cuenta": cada producto es una publicación TN<número> y sus fotos TN-<número>.
   Nada llega a Mercado Libre ni a la tienda hasta tocar Guardar y confirmar; mientras tanto el cambio vive en S.pend (queda en el teléfono). */
const API = "https://mikra-fotos.rafaelassir.workers.dev";
const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const norm = s => String(s ?? "").normalize("NFKD").replace(/[^\x00-\x7f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const igualL = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const esperar = ms => new Promise(r => setTimeout(r, ms));
const plural = (n, u, v) => `${n} ${n === 1 ? u : v}`;
const mil = n => Number(n || 0).toLocaleString("es-AR");
const TRAZO = { volver: "M15 5l-7 7 7 7", lupa: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4", x: "M6 6l12 12M18 6L6 18", mas: "M12 5v14M5 12h14", campana: "M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4",
  girar: "M20 11a8 8 0 10-2 6M20 5v6h-6", atras: "M9 7L4 12l5 5M4 12h10a5 5 0 015 5v1", ojo: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z", basura: "M5 7h14M10 4h4M7 7l1 13h8l1-13",
  estrella: "M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7l5.6-.7z", grilla: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", izq: "M15 6l-6 6 6 6", der: "M9 6l6 6-6 6", igual: "M5 9.5h14M5 14.5h14", copiar: "M8 8h11v12H8zM5 16V4h11", tel: "M12 16V5M8 9l4-4 4 4M5 15v4h14v-4", elegir: "M4 6a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2zM8.5 12l2.5 2.5 4.5-5", link: "M14 5h5v5M19 5l-8 8M17 14v5H5V7h5", salir: "M14 4H5v16h9M10 12h10M17 9l3 3-3 3" };
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TRAZO[n]}"/></svg>`;
const limpio = p => p.replace(/^COPIA:/, "");
const TN = "Tienda Nube", tope = c => c === TN ? 30 : 12, esTN = p => limpio(p).startsWith("TN-");
const chapa = c => `<span class="cta ${c === TN ? "tn" : c === "Chaya" ? "ch" : ""}">${c === TN ? "🛒 Tienda" : c}</span>`;
const nombreDe = g => g.cuenta === TN ? esc(g.nombre || g.rep) : g.rep + (g.mlas.length > 1 ? ` +${g.mlas.length - 1}` : "");
const S = { arts: [], art: null, full: null, ver: "todo", tam: 5, src: {}, k: "", color: "", items: new Map(), mal: new Set(), pend: new Map(), pasos: [], local: {}, blobs: {}, dueno: {}, copias: {}, subiendo: new Map(), firmas: new Map(), porta: [], cambios: [], visto: 0, gen: 0, q: "" };

// ── guardado en el teléfono ──
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem("fotos_" + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("fotos_" + k, JSON.stringify(v)); } catch {} }, del: k => localStorage.removeItem("fotos_" + k) };
const DB = { p: null,
  abrir() { return this.p ||= new Promise((ok, no) => { const r = indexedDB.open("fotos-mikra", 1); r.onupgradeneeded = () => { r.result.createObjectStore("items"); r.result.createObjectStore("firmas"); r.result.createObjectStore("arts"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async leer(st, ks) { try { const o = (await this.abrir()).transaction(st).objectStore(st); return await Promise.all(ks.map(k => new Promise(ok => { const r = o.get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(); }))); } catch { return ks.map(() => undefined); } },
  async poner(st, pares) { try { const o = (await this.abrir()).transaction(st, "readwrite").objectStore(st); pares.forEach(([k, v]) => o.put(v, k)); } catch {} },
  async vaciar() { try { const d = await this.abrir(); for (const s of ["items", "firmas", "arts"]) d.transaction(s, "readwrite").objectStore(s).clear(); } catch {} } };

// ── servidor ──
async function api(ruta, body, opt = {}) {
  const tk = LS.get("sesion"); let r;
  const h = tk ? { Authorization: "Bearer " + tk } : {}; if (body !== undefined && !opt.crudo) h["Content-Type"] = "application/json";
  for (let i = 0; ; i++) {
    try { r = await fetch(API + ruta, { method: body === undefined ? "GET" : "POST", headers: h, body: body === undefined ? undefined : opt.crudo ? body : JSON.stringify(body) }); break; }
    catch (e) { if (i >= (opt.unaVez ? 0 : 2)) throw new Error("Sin conexión. Probá de nuevo."); await esperar(700 * (i + 1)); }
  }
  if (opt.blob && r.ok) return r.blob();
  const d = await r.json().catch(() => ({ ok: false, error: "El servidor no contestó bien" }));
  if (d.entrar && ruta !== "/entrar") { LS.del("sesion"); login(); throw new Error("Volvé a entrar con la clave"); }
  if (!d.ok) throw Object.assign(new Error(d.error || "No se pudo"), { d });
  return d;
}
async function tandas(cosas, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, cosas.length) }, async () => { while (i < cosas.length) await fn(cosas[i++]); })); }

/** deshacer: agrega el botón que vuelve atrás ESE paso (si después se hizo otro cambio, ya no corresponde y no hace nada). */
function avisar(t, tipo = "", deshacer) {
  const d = document.createElement("div"), s = document.createElement("span"); d.className = "avi " + tipo; s.textContent = t; d.append(s); const c = $("#avisos");
  if (deshacer) { const b = document.createElement("button"), p = S.pasos.at(-1), n = S.nPaso; b.textContent = "Deshacer"; d.append(b); b.onclick = () => { if (S.nPaso === n && S.pasos.at(-1) === p) volverPaso(); else avisar("Hiciste otro cambio después. Usá la flechita de abajo."); }; }
  d.onclick = () => d.remove(); c.replaceChildren(d); setTimeout(() => d.remove(), deshacer ? 7000 : tipo === "m" ? 6500 : 3200);
}

// ── reglas (las mismas del programa de la PC) ──
const ORDEN = ["xxs", "xs", "s", "m", "l", "xl", "xxl", "2xl", "xxxl", "3xl", "4xl", "5xl", "unico"];
const ordT = t => { const b = norm(t.split(" (")[0]); return /^\d+$/.test(b) ? [0, +b, b] : ORDEN.includes(b) ? [1, ORDEN.indexOf(b), b] : [2, 0, b]; };
const cmpT = (a, b) => { const x = ordT(a), y = ordT(b); return x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0); };
const ESTADO = { paused: "pausada", closed: "finalizada", under_review: "en revisión", inactive: "inactiva", oculta: "oculta en la tienda" };
function gruposDe(a, color) {
  const sk = new Set(Object.keys(a.colores).filter(s => norm(a.colores[s]) === norm(color))), out = [];
  for (const p of a.pubs) {
    const gs = new Map();
    const agregar = (talle, pics, it, vid) => {
      const k = (vid ? "v|" : "n|") + pics.join(); let g = gs.get(k);
      if (!g) gs.set(k, g = { cuenta: p.cuenta, rep: p.rep, nombre: it.nombre, url: it.url, color, talles: [], orig: [...pics], mlas: [], vars: vid ? {} : null, cola: false });
      if (talle) g.talles.push(talle); if (!g.mlas.includes(it.id)) g.mlas.push(it.id); if (it.cola) g.cola = true;
      if (vid) (g.vars[it.id] ||= []).push(vid);
    };
    for (const [m, sks] of Object.entries(p.mla2skus)) {
      const it = S.items.get(m); if (!it || !sks.some(s => sk.has(s))) continue;
      if (it.vars.length) { for (const v of it.vars) if (sk.has(v.sku)) agregar(v.talle, v.pics, it, v.id); }
      else agregar(it.talle + (it.st && it.st !== "active" ? ` (${ESTADO[it.st] || it.st})` : ""), it.pics, it);
    }
    for (const g of gs.values()) { g.talles = g.talles.sort(cmpT).join(", "); g.clave = [g.cuenta, [...g.mlas].sort(), Object.values(g.vars || {}).flat().sort()].join("|"); out.push(g); }
  }
  return out;
}
const mlasDe = (a, color) => { const sk = color === "*" ? null : new Set(Object.keys(a.colores).filter(s => norm(a.colores[s]) === norm(color)));
  return a.pubs.flatMap(p => Object.entries(p.mla2skus).filter(([, s]) => !sk || s.some(x => sk.has(x))).map(([m]) => [p.cuenta, m])); };
function coloresDe(a) {
  const en = new Set(a.pubs.flatMap(p => Object.values(p.mla2skus).flat())), c = new Map();
  for (const [s, x] of Object.entries(a.colores)) if (en.has(s) && x) { const k = norm(x); const y = c.get(k) || [x, 0]; y[1] += a.stock[s] || 0; c.set(k, y); }
  return [...c.values()].sort((x, y) => y[1] - x[1] || (norm(x[0]) < norm(y[0]) ? -1 : 1));
}
const fotosDe = g => { const d = S.pend.get(g.clave); return d ? d.fotos : g.orig; };
function ponerFotos(g, f) {
  if (igualL(f, g.orig)) S.pend.delete(g.clave);
  else S.pend.set(g.clave, { clave: g.clave, cuenta: g.cuenta, rep: g.rep, nombre: g.nombre, mlas: g.mlas, vars: g.vars, talles: g.talles, color: g.color, articulo: S.art.nombre, orig: g.orig, fotos: f });
}
const ubicar = (l, f, pos) => { const r = l.filter(x => x !== f); if (pos == null || pos >= r.length) r.push(f); else r.splice(pos, 0, f); return r; };
function paraCuenta(p, cta) { p = limpio(p); if (cta === TN) return p; const c = S.copias[cta + "|" + p]; if (c) return c; if (esTN(p)) throw new Error("Esa foto de la tienda todavía no se pasó a Mercado Libre. Probá de nuevo."); const d = S.dueno[p]; return !d || d === cta ? p : "COPIA:" + p; }
const paso = () => { S.nPaso = (S.nPaso || 0) + 1; S.pasos.push(JSON.stringify([...S.pend])); if (S.pasos.length > 30) S.pasos.shift(); };
function volverPaso() { S.nPaso = (S.nPaso || 0) + 1; S.pend = new Map(JSON.parse(S.pasos.pop() || "[]")); pintarMuro(); guardarPend(); pintarCols(); }
function guardarPend() { LS.set("pend", [...S.pend]); LS.set("copias", S.copias); guardarSrc(); pintarBarra(); if (!S.art && $("#res")) pintarLista(); }
/** De las fotos de la tienda que están sin guardar o copiadas se recuerda la dirección (el número solo no alcanza). */
function guardarSrc() { const o = {}; for (const p of [...[...S.pend.values()].flatMap(d => [...d.fotos, ...d.orig]), ...S.porta.map(x => x.p)]) if (S.src[p]) o[p] = S.src[p]; LS.set("src", o); }
const tam = (u, t) => String(u || "").replace(/-\d+-\d+(\.\w+)$/, `-${t}$1`);
async function bajarTN(p, t) { const u = S.src[limpio(p)]; if (!u) throw new Error("No encuentro esa foto de la tienda. Tocá actualizar."); const r = await fetch(tam(u, t), { cache: "no-store", credentials: "omit" }); if (!r.ok) throw new Error("La tienda no dio la foto"); return r.blob(); }

// ── ¿es la misma imagen? (firma de 16×16, como en la PC) ──
async function firma(p) {
  p = limpio(p); if (S.firmas.has(p)) return S.firmas.get(p);
  const [g] = await DB.leer("firmas", [p]); if (g) { S.firmas.set(p, g); return g; }
  let f = null;
  try {
    const b = S.blobs[p] || esTN(p) && await bajarTN(p, "240-0") || await api("/mini/" + p, undefined, { blob: true });
    const im = await createImageBitmap(b), c = document.createElement("canvas"), e = Math.min(1, 160 / Math.max(im.width, im.height));
    const w = c.width = Math.max(16, Math.round(im.width * e)), h = c.height = Math.max(16, Math.round(im.height * e)), x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, s = [];
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {                      // promedio de cada cuadradito
      let r = 0, v = 0, a = 0, n = 0; const x0 = Math.floor(i * w / 16), x1 = Math.max(x0 + 1, Math.floor((i + 1) * w / 16)), y0 = Math.floor(j * h / 16), y1 = Math.max(y0 + 1, Math.floor((j + 1) * h / 16));
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const k = (yy * w + xx) * 4; r += d[k]; v += d[k + 1]; a += d[k + 2]; n++; }
      s.push(Math.round(r / n), Math.round(v / n), Math.round(a / n));
    }
    f = [im.width / im.height, s]; im.close();
    S.firmas.set(p, f); DB.poner("firmas", [[p, f]]);
  } catch (e) {}
  return f;
}
const distan = (a, b) => a[1].reduce((t, x, i) => t + Math.abs(x - b[1][i]), 0) / a[1].length;
/** La misma foto resubida casi no cambia en NINGÚN cuadradito; otro color en la misma pose cambia mucho en unos pocos. */
function misma(a, b) {
  if (!a || !b || Math.abs(a[0] - b[0]) > .03 || distan(a, b) >= 2) return false;
  for (let i = 0; i < a[1].length; i += 3) if (Math.abs(a[1][i] - b[1][i]) + Math.abs(a[1][i + 1] - b[1][i + 1]) + Math.abs(a[1][i + 2] - b[1][i + 2]) >= 30) return false;
  return true;
}
/** Si en la lista ya está esa foto (aunque tenga otro número), cuál es. */
function yaEsta(p, l) {
  p = limpio(p); const d = l.find(x => limpio(x) === p || ["Mikra", "Chaya"].some(c => S.copias[c + "|" + p] === limpio(x))); if (d) return d;
  const f = S.firmas.get(p); return f ? l.find(x => misma(f, S.firmas.get(limpio(x)))) : undefined;
}
async function firmarTodas(ps, avance) {
  ps = [...new Set(ps.map(limpio))].filter(p => !S.firmas.has(p));
  (await DB.leer("firmas", ps)).forEach((f, i) => f && S.firmas.set(ps[i], f));
  ps = ps.filter(p => !S.firmas.has(p)); let n = 0, mal = 0;
  await tandas(ps, 12, async p => { if (!await firma(p)) mal++; if (avance && ++n % 10 === 0) avance(n, ps.length); });
  return mal;
}

// ── fotos en pantalla ──
const mini = p => S.local[limpio(p)] || esTN(p) && tam(S.src[limpio(p)], "240-0") || `https://http2.mlstatic.com/D_NQ_NP_${limpio(p)}-V.webp`;
const grande = p => S.local[limpio(p)] || esTN(p) && S.src[limpio(p)] || `https://http2.mlstatic.com/D_NQ_NP_2X_${limpio(p)}-F.webp`;
document.addEventListener("error", e => {                                              // recién subida: ML tarda unos segundos en mostrarla
  const i = e.target; if (i.tagName !== "IMG" || !i.src.startsWith("https://http2")) return;
  const n = +(i.dataset.n || 0); if (n < 5) { i.dataset.n = n + 1; setTimeout(() => { i.src = i.src.split("?")[0] + "?r=" + (n + 1); }, 1500 * (n + 1)); }
}, true);

// ── leer publicaciones: lo guardado se ve ya, y se controla con ML por detrás ──
function meter(cta, it, t) { it.t = t; if (it.src) Object.assign(S.src, it.src); S.items.set(it.id, it); for (const p of it.pics) S.dueno[p] ||= cta; for (const v of it.vars) for (const p of v.pics) S.dueno[p] ||= cta; }
async function traer(pares, edad, avance) {
  const falta = pares.filter(([, m]) => !S.items.has(m));
  (await DB.leer("items", falta.map(x => x[1]))).forEach((it, i) => it && meter(falta[i][0], it, it.t));
  const lim = Date.now() - edad, pedir = pares.filter(([, m]) => (S.items.get(m)?.t || 0) < lim), lotes = [];
  for (const cta of ["Mikra", "Chaya", TN]) { const l = pedir.filter(x => x[0] === cta).map(x => x[1]); for (let i = 0; i < l.length; i += 20) lotes.push([cta, l.slice(i, i + 20)]); }
  let n = 0; const mal = [];
  await tandas(lotes, 6, async ([cuenta, mlas]) => {
    try { const d = await api("/leer", { cuenta, mlas }), t = Date.now(); d.items.forEach(it => { if (it.cola) t && (it.t = 0); meter(cuenta, it, it.cola ? 0 : t); }); d.mal.forEach(m => mal.push(m)); DB.poner("items", d.items.filter(i => !i.cola).map(i => [i.id, i])); }
    catch (e) { mal.push(...mlas); }
    n += mlas.length; if (avance) avance(n, pedir.length);
  });
  mal.forEach(m => S.mal.add(m)); pedir.forEach(([, m]) => { if (!mal.includes(m)) S.mal.delete(m); });
  return { pedidas: pedir.length, mal };
}

// ── instalar como app ──
let _inst = null;
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const btnInstalar = () => `<button class="inst" data-a="instalar" ${instalada() ? "hidden" : ""}><img src="icon-192.png" alt=""><span><b>Instalar la app</b><small>Queda con su ícono, como cualquier otra</small></span><span class="b a">Instalar</span></button>`;
const verInstalar = si => $$(".inst").forEach(b => b.hidden = !si);
addEventListener("beforeinstallprompt", e => { e.preventDefault(); _inst = e; verInstalar(true); });
addEventListener("appinstalled", () => { _inst = null; verInstalar(false); avisar("Instalada. Buscá el ícono Fotos en tu celular.", "v"); });
/** Si el navegador lo permite, sale su cartel de instalar; si no, se explica dónde está en ESE navegador. */
async function instalar() {
  if (_inst) { const e = _inst; _inst = null; e.prompt(); await e.userChoice; return; }
  const u = navigator.userAgent, li = l => `<ol class="pasos">${l.map(x => `<li>${x}</li>`).join("")}</ol>`;
  const ios = /iPhone|iPad/.test(u), sam = /SamsungBrowser/.test(u), dentro = /; wv\)|FBAN|FBAV|Instagram|WhatsApp/.test(u);
  hoja(cabHoja("Instalar la app") + (dentro ? `<p>Esta ventana es de otra aplicación y no deja instalar.</p>` + li(["Tocá los tres puntitos <b>⋮</b>", "Elegí <b>Abrir en Chrome</b>", "Ahí tocá de nuevo <b>Instalar</b>"])
    : ios ? li(["Abrila en <b>Safari</b>", "Tocá el botón <b>Compartir</b>", "Elegí <b>Agregar a inicio</b>"])
    : sam ? li(["Tocá las tres rayitas <b>☰</b>, abajo a la derecha", "Elegí <b>Agregar página a</b>", "Tocá <b>Pantalla de inicio</b> (o <b>Aplicaciones</b>)"])
    : li(["Tocá los tres puntitos <b>⋮</b>, arriba a la derecha", "Elegí <b>Agregar a la pantalla principal</b> o <b>Instalar app</b>", "Confirmá con <b>Instalar</b>"]) + `<p class="nota">Si dice “Abrir Fotos”, ya la tenés instalada: buscá el ícono en el celular.</p>`));
}

// ══ pantallas ══
function login(err = "") {
  S.art = null; cerrarHojas(); $("#barra").innerHTML = "";
  $("#app").innerHTML = `<div class="login"><form id="fe"><img src="icon-192.png" alt=""><h1>Fotos</h1><p>Entrá con la clave del stock</p>
    <input type="text" name="usuario" value="fotos" autocomplete="username" hidden>
    <div class="clave"><input id="clave" type="password" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="current-password" placeholder="Clave" aria-label="Clave" required><button type="button" class="ico" data-a="verclave" aria-label="Ver la clave">${ic("ojo")}</button></div>
    <button class="b a x">Entrar</button><div class="err" role="alert">${esc(err)}</div></form>${btnInstalar()}</div>`;
  $("#fe").onsubmit = async e => {
    e.preventDefault(); const b = $("#fe .b"), clave = $("#clave").value; b.disabled = true; b.textContent = "Entrando…"; $("#fe .err").textContent = "";
    try { const d = await api("/entrar", { clave, equipo: navigator.userAgent.slice(0, 60) }, { unaVez: true }); LS.set("sesion", d.token); navigator.storage?.persist?.(); inicio(); }
    catch (x) { b.disabled = false; b.textContent = "Entrar"; $("#fe .err").textContent = x.message; $("#clave").select(); }
  };
}
async function inicio() {
  S.art = S.full = null; S.k = ""; S.color = ""; S.gen++;
  if (!S.arts.length) S.arts = LS.get("arts", []);
  $("#app").innerHTML = `<header class="cab"><div class="fila"><img src="icon-192.png" alt="" width="28" height="28" style="border-radius:7px;flex:none;vertical-align:middle;margin:0 6px"><h1>Fotos</h1>${btnCambios()}<button class="ico" data-a="salir" aria-label="Salir">${ic("salir")}</button></div>
    <div class="buscar">${ic("lupa")}<input id="q" type="search" placeholder="Buscar artículo" aria-label="Buscar artículo" autocomplete="off" enterkeyhint="search" value="${esc(S.q)}"><span class="cuan" id="cuan" aria-live="polite"></span><button class="ico" data-a="borrarq" aria-label="Borrar" hidden>${ic("x")}</button></div></header><div class="cinst">${btnInstalar()}</div><main id="res"></main>`;
  $("#q").oninput = e => { S.q = e.target.value; pintarLista(); }; $("#q").onkeydown = e => { if (e.key === "Enter") $("#res .art")?.click(); };
  pintarLista(); pintarBarra();
  if (Date.now() - (S.tArts || 0) > 300000) try { const d = await api("/articulos"); S.tArts = Date.now(); if (d.arts.length) { S.arts = d.arts; LS.set("arts", d.arts); } if (!S.art) pintarLista(); } catch (e) { if (LS.get("sesion")) avisar(e.message, "m"); }
}
function pintarLista() {
  const r = $("#res"); if (!r) return; const q = norm(S.q).split(" ").filter(Boolean); $(".buscar [data-a=borrarq]").hidden = !S.q;
  const sin = new Map(); for (const d of S.pend.values()) sin.set(d.articulo, (sin.get(d.articulo) || 0) + 1);
  const fila = a => { const n = sin.get(a[1]); return `<button class="art" data-a="abrir" data-k="${esc(a[0])}">${a[3] ? `<img class="ph" loading="lazy" alt="" src="${a[3].startsWith("https:") ? esc(tam(a[3], "240-0")) : `https://http2.mlstatic.com/D_NQ_NP_${a[3]}-V.webp`}">` : `<span class="ph"></span>`}<span class="tx"><b>${resaltar(a[1], q)}</b><small>${a[2] > 0 ? mil(a[2]) + " en stock" : "Sin stock"}</small></span>${n ? `<span class="pen">${n} sin guardar</span>` : ""}${ic("der")}</button>`; };
  const l = S.arts.filter(a => q.every(p => a[0].includes(p))), con = q.length ? [] : S.arts.filter(a => sin.has(a[1])), rec = q.length ? [] : LS.get("rec", []).map(k => S.arts.find(a => a[0] === k)).filter(a => a && !con.includes(a)).slice(0, 5);
  $("#cuan").textContent = q.length && l.length ? plural(l.length, "artículo", "artículos") : "";
  r.innerHTML = !S.arts.length ? `<div class="lista">${'<div class="art hu"><span class="ph"></span><span class="tx"><i></i><i></i></span></div>'.repeat(8)}</div><p class="nota cen">Preparando la lista de artículos…</p>` : !l.length ? `<div class="nada"><p><b>No hay artículos con “${esc(S.q)}”</b><br>Probá con menos letras o una sola palabra.</p><button class="b" data-a="borrarq">Borrar la búsqueda</button></div>` :
    (con.length ? `<h2>Con cambios sin guardar</h2><div class="lista">${con.map(fila).join("")}</div>` : "") + (rec.length ? `<h2>Últimos que abriste</h2><div class="lista">${rec.map(fila).join("")}</div>` : "") + (con.length || rec.length ? `<h2>Todos, por stock</h2>` : "") + `<div class="lista">${l.slice(0, 400).map(fila).join("")}</div>`;
}
/** Marca en el nombre las letras buscadas (sin importar acentos). */
function resaltar(t, q) {
  const s = [...t], k = s.map(norm1), on = s.map(() => false), j = k.join("");
  if (j.length === s.length) for (const p of q) for (let i = j.indexOf(p); i >= 0; i = j.indexOf(p, i + p.length)) on.fill(true, i, i + p.length);
  return s.map((c, i) => (on[i] && !on[i - 1] ? "<mark>" : "") + esc(c) + (on[i] && !on[i + 1] ? "</mark>" : "")).join("");
}
const norm1 = c => c.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase() || " ";
const btnCambios = () => `<button class="ico punto" data-a="cambios" aria-label="Cambios mandados">${ic("campana")}<i id="nc" hidden></i></button>`;

async function abrir(k, nav = true) {
  ++S.gen; const ab = S.abre = (S.abre || 0) + 1, sigue = () => S.abre === ab && S.k === k; S.k = k; S.color = ""; S.art = S.full = null; S.pasos = [];
  const n = S.arts.find(a => a[0] === k)?.[1] || k;
  if (nav) history.pushState({ art: k }, "");
  $("#app").innerHTML = `<header class="cab"><div class="fila"><button class="ico" data-a="volver" aria-label="Volver">${ic("volver")}</button><h1><span id="nom">${esc(n)}</span></h1>${btnCambios()}<button class="ico" data-a="releer" aria-label="Actualizar">${ic("girar")}</button></div><div class="cfila"><button class="tcol" data-a="vercolores" id="tcol" hidden></button><div class="cols" id="cols"></div></div></header><div class="ver" id="ver"></div><main id="muro">${huecos(3)}</main>`;
  scrollTo(0, 0); pintarBarra(); pintarVer();
  const pintar = a => { if (!sigue()) return; const antes = S.art; S.full = a; S.art = filtrar(a); if (!antes) { const cs = coloresDe(a); verColor(cs[0]?.[0] || "*"); } else pintarCols(); };
  const [gua] = await DB.leer("arts", [k]); if (gua) pintar(gua);
  try { const d = await api("/articulo?k=" + encodeURIComponent(k)); DB.poner("arts", [[k, d.a]]); const cambio = JSON.stringify(gua?.pubs) !== JSON.stringify(d.a.pubs); pintar(d.a); if (gua && cambio && sigue()) verColor(S.color, true); }
  catch (e) { if (!gua && sigue()) $("#muro").innerHTML = `<p class="nada">${esc(e.message)}</p>`; }
  LS.set("rec", [k, ...LS.get("rec", []).filter(x => x !== k)].slice(0, 8));
}
/** Qué se ve (y qué se toca con "Ponerla en…" o "Igualar"): todo, solo Mercado Libre o solo la tienda. */
const filtrar = a => S.ver === "todo" ? a : { ...a, pubs: a.pubs.filter(p => (p.cuenta === TN) === (S.ver === "tn")) };
function pintarVer() {
  const v = $("#ver"); if (!v) return; document.documentElement.style.setProperty("--fila", S.tam); document.documentElement.style.setProperty("--ancho", { 4: 132, 5: 104, 6: 84 }[S.tam] + "px");
  v.innerHTML = `<div class="seg s3">${[["todo", "Todo"], ["ml", "M. Libre"], ["tn", "🛒 Tienda"]].map(([k, t]) => `<button data-a="ver" data-v="${k}" class="${S.ver === k ? "on" : ""}" aria-pressed="${S.ver === k}">${t}</button>`).join("")}</div><button class="tam" data-a="tam" aria-label="Tamaño de las fotos: ${S.tam} por fila">${ic("grilla")}${S.tam}</button>`;
}
function pintarCols() {
  const c = $("#cols"); if (!c || !S.art) return; const x = c.scrollLeft, con = new Set([...S.pend.values()].filter(d => d.articulo === S.art.nombre).map(d => norm(d.color)));
  const port = {}; for (const [col] of coloresDe(S.art)) port[col] = gruposDe(S.art, col).map(g => fotosDe(g)[0]).find(Boolean);
  c.innerHTML = coloresDe(S.art).map(([n, st]) => `<button class="col ${n === S.color ? "on" : ""} ${con.has(norm(n)) ? "p" : ""}" data-a="color" data-c="${esc(n)}">${port[n] ? `<img alt="" loading="lazy" src="${mini(port[n])}">` : `<span class="ph"></span>`}${esc(n)} <small>${mil(st)}</small></button>`).join("") + `<button class="col t ${S.color === "*" ? "on" : ""}" data-a="color" data-c="*">Todos juntos</button>`;
  c.scrollLeft = x; const n = coloresDe(S.art).length, t = $("#tcol"); t.hidden = n < 4; t.setAttribute("aria-label", `Ver los ${n} colores juntos`); t.innerHTML = `${ic("grilla")}<span>${n}</span>`;
}
/** Todos los colores en una sola pantalla, con foto grande y buscador. */
function elegirColor() {
  const con = new Set([...S.pend.values()].filter(d => d.articulo === S.art.nombre).map(d => norm(d.color))), cs = coloresDe(S.art).map(([n, st]) => [n, st, gruposDe(S.art, n).map(g => fotosDe(g)[0]).find(Boolean)]);
  const v = hoja(`${cabHoja(plural(cs.length, "color", "colores"), "Ordenados por stock.")}${cs.length > 9 ? `<div class="buscar">${ic("lupa")}<input id="qc" type="search" placeholder="Buscar color" aria-label="Buscar color" autocomplete="off"></div>` : ""}<div class="cgrid" id="cg"></div><div class="fin"><button class="b x" data-cl="*">Ver todos juntos</button></div>`);
  const dib = () => { const q = norm($("#qc", v)?.value || ""), l = cs.filter(x => norm(x[0]).includes(q)); $("#cg", v).innerHTML = l.map(([n, st, p]) => `<button class="cg ${n === S.color ? "on" : ""}" data-cl="${esc(n)}">${p ? `<img alt="" loading="lazy" src="${esc(mini(p))}">` : `<span class="ph"></span>`}<b>${esc(n)}</b><small>${st > 0 ? mil(st) + " en stock" : "Sin stock"}</small>${con.has(norm(n)) ? `<span class="pen">Sin guardar</span>` : ""}</button>`).join("") || `<p class="nada">No hay ningún color con ese nombre.</p>`; }; dib();
  if ($("#qc", v)) $("#qc", v).oninput = dib; $(".cg.on", v)?.scrollIntoView({ block: "nearest" });
  v.addEventListener("click", async e => { const b = e.target.closest("[data-cl]"); if (b) { await cerrar(); verColor(b.dataset.cl); } });
}
/** Muestra un color ("*" = todos): enseguida lo que ya se tenía, y después lo controla con ML. */
async function verColor(c, quieto) {
  const g = quieto ? S.gen : ++S.gen; S.color = c; const pares = mlasDe(S.art, c), vig = () => S.gen === g && S.color === c;
  const cache = await DB.leer("items", pares.filter(([, m]) => !S.items.has(m)).map(x => x[1])); if (!vig()) return;
  pares.filter(([, m]) => !S.items.has(m)).forEach(([cta, m], i) => cache[i] && meter(cta, cache[i], cache[i].t));
  pintarCols(); if (!quieto) { $("#cols .on")?.scrollIntoView({ inline: "center", block: "nearest" }); scrollTo(0, 0); }
  const hay = pares.every(([, m]) => S.items.has(m)); if (hay || quieto) pintarMuro(); else $("#muro").innerHTML = `<div class="busca"><span id="av">Buscando las fotos…</span><progress id="avp"></progress></div>${huecos(3)}`;
  const antes = huellaMuro(), r = await traer(pares, quieto ? 0 : c === "*" ? 600000 : 90000, (n, t) => { const a = $("#av"); if (a && t > 20) { a.textContent = `Buscando las fotos… ${n} de ${t}`; const p = $("#avp"); p.max = t; p.value = n; } });
  if (!vig()) return;
  if (!hay || huellaMuro() !== antes) { if (S.arr) S.luego = true; else pintarMuro(); }
  pintarCols();
  if (r.mal.length) avisar(`No pude leer ${plural(r.mal.length, "publicación", "publicaciones")}. Tocá actualizar.`, "m");
  if (c !== "*" && pares.length < 60) firmarTodas(grupos().flatMap(x => x.orig));      // para reconocer repetidas al igualar
  if (!quieto) setTimeout(() => S.gen === g && portadasQueFaltan(g), 500);
}
/** Precarga: una publicación de cada color, para su fotito en la barra y que abra enseguida. */
async function portadasQueFaltan(g) {
  const ps = []; for (const [c] of coloresDe(S.art)) { const l = mlasDe(S.art, c); if (!l.some(([, m]) => S.items.has(m)) && l[0]) ps.push(l[0]); }
  if (ps.length) { await traer(ps, 86400000); if (S.gen === g) pintarCols(); }
  const cs = coloresDe(S.art).slice(0, 4).flatMap(([c]) => mlasDe(S.art, c)).slice(0, 120); if (S.gen === g) { await traer(cs, 900000); if (S.gen === g) pintarCols(); }
}
const grupos = () => !S.art ? [] : S.color === "*" ? coloresDe(S.art).flatMap(([c]) => gruposDe(S.art, c)) : gruposDe(S.art, S.color);
const huellaMuro = () => JSON.stringify(grupos().map(g => [g.clave, g.orig, g.cola]));
let G = new Map();
function pintarMuro() {
  if (S.arr) { S.luego = true; return; }                                                  // está arrastrando: se dibuja al soltar
  const m = $("#muro"); if (!m || !S.art) return; let h = "", perdidos = 0; G = new Map();
  for (const [c, st] of S.color === "*" ? coloresDe(S.art) : [[S.color, 0]]) {
    const gs = gruposDe(S.art, c); if (S.color === "*" && gs.length) h += `<div class="tit">${esc(c)} <small>${mil(st)} en stock</small></div>`;
    for (const g of gs) {
      if (G.has(g.clave)) continue;                                                        // producto de la tienda con varios colores: va una sola vez
      const d = S.pend.get(g.clave); if (d && !igualL(d.orig, g.orig)) { S.pend.delete(g.clave); perdidos++; }      // cambió allá: no se pisa
      G.set(g.clave, g); h += tarjeta(g);
    }
  }
  if (h && S.ver === "todo" && S.color !== "*" && !mlasDe(S.art, S.color).some(x => x[0] === TN)) h += `<p class="nota cen">🛒 ${esc(S.color)} no está en Tienda Nube.</p>`;
  m.innerHTML = h || `<p class="nada">${S.ver === "tn" ? "No está en Tienda Nube." : S.ver === "ml" ? "No está en Mercado Libre." : "Este color no tiene fotos publicadas."}</p>`;
  if (perdidos) { avisar(`${plural(perdidos, "publicación cambió", "publicaciones cambiaron")} mientras tanto: descarté lo que tenías sin guardar ahí.`, "m"); guardarPend(); }
}
function tarjeta(g) {
  const f = fotosDe(g), p = !igualL(f, g.orig), sub = S.subiendo.get(g.clave) || 0, tn = g.cuenta === TN, max = tope(g.cuenta);
  const est = g.cola ? `<span class="est g">Guardando…</span>` : f.length > max ? `<span class="est m">Hasta ${max} fotos: sacá ${f.length - max}</span>` : p && !f.length ? `<span class="est m">Tiene que quedar al menos una foto</span>` : p ? `<span class="est">Sin guardar</span>` : "";
  const cs = tn ? [...new Set((S.full.pubs.find(x => x.rep === g.rep)?.mla2skus[g.rep] || []).map(k => S.full.colores[k]).filter(Boolean))] : [];
  const url = tn ? /^https:\/\/www\.mikra\.com\.ar\//.test(g.url || "") ? g.url : "https://www.mikra.com.ar/" : `https://articulo.mercadolibre.com.ar/MLA-${g.rep.slice(3)}`;
  return `<section class="card ${p ? "p" : ""}" data-g="${esc(g.clave)}"><div class="enc"><div><div class="n">${chapa(g.cuenta)}${nombreDe(g)}</div><div class="ta">${g.talles ? "Talle " + esc(g.talles) : "Sin talle"}<span class="cnt ${f.length >= max ? "ll" : ""}" title="${f.length} de ${max} fotos" aria-label="${f.length} de ${max} fotos">${f.length}/${max}</span>${est}</div>${cs.length > 1 ? `<div class="n">Mismas fotos para: ${esc(cs.join(", "))}</div>` : ""}</div>
    ${g.cola || !f.length ? "" : `<button class="ico su" data-a="agregar" title="Agregar o pegar fotos" aria-label="Agregar o pegar fotos">${ic("mas")}<span>Agregar</span></button><button class="ico n" data-a="igualar" title="Poner estas mismas fotos en las demás de ${esc(g.color)}" aria-label="Igualar las demás publicaciones de ${esc(g.color)}">${ic("igual")}<span>Igualar</span></button>`}${f.length ? `<button class="ico n" data-a="copiar" title="Elegir fotos para copiar o sacar" aria-label="Elegir fotos para copiar o sacar">${ic("elegir")}<span>Elegir</span></button>` : ""}${p ? `<button class="ico" data-a="descartar" aria-label="Descartar cambios de esta publicación">${ic("atras")}<span>Deshacer</span></button>` : `<a class="ico n" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Ver en ${tn ? "la tienda" : "Mercado Libre"}">${ic("link")}<span>Abrir</span></a>`}</div>
    <div class="grid">${f.map((x, i) => `<button class="foto ${g.orig.includes(x) ? "" : "nu"}" data-a="foto" data-p="${esc(x)}" aria-label="Foto ${i + 1}"><img alt="" loading="lazy" draggable="false" src="${esc(mini(x))}"><i>${nro(i)}</i></button>`).join("")}${'<div class="foto sube"></div>'.repeat(sub)}${g.cola || f.length || sub ? "" : `<button class="foto mas" data-a="agregar" aria-label="Agregar o pegar fotos">${ic("mas")}${S.porta.length ? "Pegar" : "Agregar"}</button>`}</div></section>`;
}
const nro = i => i ? i + 1 : "Portada";
const huecos = n => `<div class="card hu"><div class="enc"><div><i></i><i></i></div></div><div class="grid">${'<span class="foto"></span>'.repeat(5)}</div></div>`.repeat(n);
const tarjetaDe = c => $$(".card").find(e => e.dataset.g === c);
function repintar(g) { const e = tarjetaDe(g.clave); if (e) { const t = document.createElement("template"); t.innerHTML = tarjeta(g); e.replaceWith(t.content.firstChild); } }
function pintarBarra() {
  const n = [...S.pend.values()].length, b = $("#barra");
  b.innerHTML = n ? `<div class="bar"><b>${plural(n, "cambio", "cambios")} sin guardar</b>${S.pasos.length && S.art ? `<button class="ico" data-a="paso" aria-label="Deshacer el último paso">${ic("atras")}</button>` : ""}<button class="b" data-a="revisar">Guardar</button></div>` : "";
  const i = $("#nc"); if (i) { const l = S.cambios, c = l.filter(x => x.n.cola || x.n.haciendo).length, m = l.filter(x => x.n.error && x.id > S.visto).length; i.hidden = !c && !m; i.className = m ? "mal" : ""; i.textContent = m ? "!" : "…"; }
}

// ── hojas de abajo ──
const pila = [];
function hoja(html, alCerrar) {
  const v = document.createElement("div"); v.className = "velo"; v.innerHTML = `<div class="hoja" role="dialog" aria-modal="true">${html}</div>`;
  v.onclick = e => { if (e.target === v) history.back(); }; $("#hojas").append(v); pila.push({ v, alCerrar }); history.pushState({ hoja: pila.length, art: S.k }, ""); document.body.style.overflow = "hidden"; return v;
}
function sacarHoja() { const h = pila.pop(); if (!h) return; h.v.remove(); h.alCerrar?.(); if (!pila.length) document.body.style.overflow = ""; }
function cerrarHojas() { while (pila.length) sacarHoja(); }
const cerrar = () => new Promise(ok => { if (!pila.length) return ok(); addEventListener("popstate", () => setTimeout(ok, 0), { once: true }); history.back(); });
addEventListener("popstate", e => { const n = e.state?.hoja || 0; if (pila.length > n) { while (pila.length > n) sacarHoja(); return; } if (!LS.get("sesion")) return; const a = e.state?.art || ""; if (a !== S.k) a ? abrir(a, false) : inicio(); });
const cabHoja = (t, sub) => `<div class="enc"><h3>${t}</h3><button class="ico" data-a="cerrar" aria-label="Cerrar">${ic("x")}</button></div>${sub ? `<div class="sub">${sub}</div>` : ""}`;
const preguntar = (t, sub, si, cl = "a") => new Promise(ok => { let r = false; const v = hoja(`${cabHoja(t, sub)}<div class="fin"><button class="b" data-a="cerrar">Cancelar</button><button class="b ${cl}" id="si">${si}</button></div>`, () => ok(r)); $("#si", v).onclick = () => { r = true; history.back(); }; });

// ── una foto ──
function verFoto(g, p) {
  let que = "color";
  const dib = () => { const f = fotosDe(g), i = f.indexOf(p); if (i < 0) { history.back(); return; }
    const op = [["color", `Todo ${esc(g.color)}`], ...(g.cuenta === TN ? [] : [["pub", "Toda esta publicación"]]), ["todo", "Todo el artículo"]];
    $(".hoja", v).innerHTML = `${cabHoja(`Foto ${i + 1} de ${f.length}`, `${g.cuenta} · ${esc(g.color)}${g.talles ? " · Talle " + esc(g.talles) : ""}`)}<div class="visor"><img class="gran" alt="Foto ${i + 1}" draggable="false" src="${esc(grande(p))}">${i ? `<button class="ir a" data-ir="${i - 1}" aria-label="Ver la foto anterior">${ic("izq")}</button>` : ""}${i < f.length - 1 ? `<button class="ir s" data-ir="${i + 1}" aria-label="Ver la foto siguiente">${ic("der")}</button>` : ""}</div>${f.length > 1 ? `<div class="tira vis">${f.map((x, k) => `<button data-ir="${k}" class="${x === p ? "on" : ""}" aria-label="Ver la foto ${k + 1}"><img alt="" src="${esc(mini(x))}"></button>`).join("")}</div>` : ""}` + (g.cola ? `<p class="nada">Se está guardando. En unos segundos la podés cambiar.</p>` :
      `<div class="tres cinco"><button data-m="0" ${i ? "" : "disabled"}>${ic("estrella")}Portada</button><button data-m="${i - 1}" ${i ? "" : "disabled"}>${ic("izq")}Mover antes</button><button data-m="${i + 1}" ${i < f.length - 1 ? "" : "disabled"}>${ic("der")}Mover después</button><button data-m="c">${ic("copiar")}Copiar</button><button class="r" data-m="x">${ic("basura")}Sacar</button></div>` +
      `<div class="pon"><b>Ponerla también en</b><div class="seg ${op.length > 2 ? "s3" : ""}">${op.map(([k, t]) => `<button data-que="${k}" class="${k === que ? "on" : ""}">${t}</button>`).join("")}</div><div class="cu">${[["1ª", 0], ["2ª", 1], ["3ª", 2], ["Última", ""]].map(([n, x]) => `<button class="b" data-pon data-v="${x}">${n}</button>`).join("")}</div>${S.ver === "todo" ? "" : `<small>Solo en ${S.ver === "tn" ? "Tienda Nube" : "Mercado Libre"}, que es lo que estás viendo.</small>`}</div>`); const t = $(".vis", v), o = $(".vis .on", v); if (o) t.scrollLeft = o.offsetLeft - t.clientWidth / 2 + o.offsetWidth / 2; };
  const v = hoja(""); dib();
  const irA = k => { const f = fotosDe(g); if (k >= 0 && k < f.length && f[k] !== p) { p = f[k]; dib(); } }; let tx = null, ty = 0;
  v.addEventListener("touchstart", e => { const t = e.touches; tx = t.length === 1 && e.target.closest(".visor") ? t[0].clientX : null; ty = t[0].clientY; }, { passive: true });
  v.addEventListener("touchend", e => { if (tx === null) return; const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty; tx = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) irA(fotosDe(g).indexOf(p) + (dx < 0 ? 1 : -1)); });
  v.irA = d => irA(fotosDe(g).indexOf(p) + d);
  v.addEventListener("click", async e => {
    const m = e.target.closest("[data-m]"), q = e.target.closest("[data-pon]"), w = e.target.closest("[data-que]"), ir = e.target.closest("[data-ir]"); if (ir) return irA(+ir.dataset.ir);
    if (w) { que = w.dataset.que; $$("[data-que]", v).forEach(b => b.classList.toggle("on", b === w)); }
    if (m?.dataset.m === "c") { await cerrar(); copiar(g, [p]); return; }
    if (m) { const f = [...fotosDe(g)], i = f.indexOf(p); paso(); if (m.dataset.m === "x") f.splice(i, 1); else { f.splice(i, 1); f.splice(+m.dataset.m, 0, p); } cambiar(g, f); if (m.dataset.m === "x") { history.back(); avisar("Foto sacada. Falta Guardar.", "", true); } else dib(); }
    if (q) { const pos = q.dataset.v === "" ? null : +q.dataset.v; await cerrar(); ponerEn(g, p, pos, que); }
  });
}
function cambiar(g, f) { ponerFotos(g, f); repintar(g); guardarPend(); pintarCols(); }
/** Una o varias fotos en uno o muchos grupos. Donde ya hay una igual (aunque tenga otro número) se acomoda esa: nunca se repite.
 *  que: "aca" (solo esta), "color", "pub" o "todo". pegar: si va al final y ya estaba, se deja donde está. */
async function ponerEn(g, ps, pos, que, pegar) {
  if (S.ocupado) return avisar("Esperá un segundo: estoy terminando lo anterior"); S.ocupado = true; const gen = S.k; ps = [].concat(ps);
  try {
    const a = S.art, pub = a.pubs.find(x => x.rep === g.rep && x.cuenta === g.cuenta), sub = que === "pub" ? { ...a, pubs: [pub] } : a, cs = que === "color" || que === "aca" ? [g.color] : coloresDe(sub).map(x => x[0]);
    if (que !== "color" && que !== "aca") avisar("Preparando las fotos…");
    if (que !== "aca") {
      const r = await traer(cs.flatMap(c => mlasDe(sub, c)).filter((x, i, l) => l.findIndex(y => y[1] === x[1]) === i), 300000);
      if (r.mal.length) throw new Error(`No pude leer ${plural(r.mal.length, "publicación", "publicaciones")}. Probá de nuevo.`);
    }
    let gs = cs.flatMap(c => gruposDe(sub, c)); if (que === "aca") gs = gs.filter(x => x.clave === g.clave);
    if (!gs.length) throw new Error("Esa publicación cambió recién. Probá de nuevo.");
    const mal = await firmarTodas([...ps, ...gs.flatMap(fotosDe)], (n, t) => { if (n % 60 === 0) avisar(`Comparando las fotos… ${n} de ${t}`); });
    if (ps.some(p => !S.firmas.get(limpio(p)))) throw new Error("No pude abrir esa foto para compararla. Probá de nuevo."); if (S.k !== gen) return;
    await aML(ps, gs); if (S.k !== gen) return;
    paso(); let n = 0, ya = 0, llenos = 0, cola = 0; const vistos = new Set();
    for (const x of gs) {
      if (vistos.has(x.clave)) continue; vistos.add(x.clave); if (x.cola) { cola++; continue; } const f = fotosDe(x); let nu = [...f];
      ps.forEach((p, i) => { const y = yaEsta(p, nu); if (!(y && pegar && pos == null)) nu = ubicar(nu, y || paraCuenta(p, x.cuenta), pos == null ? null : pos + i); });
      if (igualL(nu, f)) { ya++; continue; } if (nu.length > tope(x.cuenta)) { llenos++; continue; } ponerFotos(x, nu); n++;
    }
    if (!n) S.pasos.pop(); pintarMuro(); guardarPend(); pintarCols(); const una = ps.length === 1;
    avisar((n ? (que === "aca" ? "Listo." : `${una ? "Puesta" : "Puestas"} en ${plural(n, "grupo", "grupos")}.`) + " Falta Guardar." : llenos || cola ? "" : una ? "Ya estaba." : "Ya estaban.") + (llenos ? ` ${que === "aca" ? "No entran" : `En ${llenos} no entran`}: el máximo es ${que === "aca" ? tope(g.cuenta) : 12} fotos.` : "") + (cola ? (que === "aca" ? " Se está guardando: esperá unos segundos." : ` ${cola} se están guardando.`) : "") + (mal ? ` ${plural(mal, "foto no se pudo", "fotos no se pudieron")} comparar: fijate que no quede repetida.` : ""), n ? "v" : llenos ? "m" : "", n > 0);
  } catch (e) { avisar(e.message, "m"); } finally { S.ocupado = false; }
}
/** Fotos de la tienda que van a publicaciones de Mercado Libre: se suben a las dos cuentas (una sola vez). No toca ninguna publicación. */
async function aML(ps, gs) {
  const ml = gs.filter(x => x.cuenta !== TN), f = [...new Set(ps.map(limpio))].filter(p => esTN(p) && !(S.copias["Mikra|" + p] && S.copias["Chaya|" + p]) && ml.some(x => !yaEsta(p, fotosDe(x).concat(x.orig))));
  if (!f.length) return; avisar(`Pasando ${plural(f.length, "foto", "fotos")} de la tienda a Mercado Libre…`);
  await tandas(f, 2, async p => { const b = await achicar(await bajarTN(p, "1024-1024"), "la foto de la tienda"), d = await api("/subir", b, { crudo: true }); await subida(d, b); S.copias["Mikra|" + p] = d.Mikra; S.copias["Chaya|" + p] = d.Chaya; });
}
/** Recién subida a las dos cuentas: se ve ya (desde el teléfono) y se sabe que las dos son la misma. */
async function subida(d, b) {
  const u = URL.createObjectURL(b); S.local[d.Mikra] = S.local[d.Chaya] = u; S.blobs[d.Mikra] = S.blobs[d.Chaya] = b; await Promise.all([firma(d.Mikra), firma(d.Chaya)]);
  S.dueno[d.Mikra] = "Mikra"; S.dueno[d.Chaya] = "Chaya"; S.copias["Chaya|" + d.Mikra] = d.Chaya; S.copias["Mikra|" + d.Chaya] = d.Mikra;
}
/** Si hay de las dos (Mercado Libre y tienda), pregunta en cuáles. */
function pedirIgualar(g) {
  const gs = gruposDe(S.art, g.color).filter(x => x.clave !== g.clave), t = gs.filter(x => x.cuenta === TN).length, m = gs.length - t; if (!t || !m) return igualar(g);
  const v = hoja(`${cabHoja("Poner estas mismas fotos en…", `Las de ${esc(g.color)} quedan iguales y en el mismo orden.`)}<div class="ops"><button class="b x" data-d="tn">🛒 Tienda Nube (${t})</button><button class="b x" data-d="ml">${g.cuenta === TN ? "" : "Las demás de "}Mercado Libre (${m})</button><button class="b x a" data-d="todo">En todas (${gs.length})</button></div>`);
  v.addEventListener("click", async e => { const b = e.target.closest("[data-d]"); if (b) { await cerrar(); igualar(g, b.dataset.d); } });
}
/** Las demás publicaciones de este color quedan con las mismas fotos y en el mismo orden. */
async function igualar(g, donde = "todo") {
  if (S.ocupado) return; S.ocupado = true;
  try {
    const gs = gruposDe(S.art, g.color).filter(x => x.clave !== g.clave && !x.cola && (donde === "todo" || (x.cuenta === TN) === (donde === "tn"))), gen = S.k; if (!gs.length) return avisar("No hay otras publicaciones de este color");
    await firmarTodas([...fotosDe(g), ...gs.flatMap(x => [...fotosDe(x), ...x.orig])]);
    if (fotosDe(g).some(p => !S.firmas.get(limpio(p)))) throw new Error("No pude abrir todas las fotos para compararlas. Probá de nuevo.");
    await aML(fotosDe(g), gs); if (S.k !== gen) return;
    paso(); let n = 0;
    for (const x of gs) { const f = fotosDe(x), nu = []; for (const p of fotosDe(g)) { const y = yaEsta(p, f.concat(x.orig)) || paraCuenta(p, x.cuenta); if (!nu.includes(y)) nu.push(y); } if (!igualL(nu, f)) { ponerFotos(x, nu); n++; } }
    if (!n) S.pasos.pop(); pintarMuro(); guardarPend(); pintarCols(); avisar(n ? `Igualadas ${plural(n, "publicación", "publicaciones")}. Falta Guardar.` : "Ya estaban iguales", n ? "v" : "", n > 0);
  } catch (e) { avisar(e.message, "m"); } finally { S.ocupado = false; }
}

// ── copiar y pegar: las últimas 40 copiadas quedan en el teléfono, sirven para otro color, otro artículo y la otra cuenta ──
const MAXP = 40;
function copiar(g, ps) {
  const otra = g.cuenta === "Mikra" ? "Chaya" : "Mikra", t = Date.now(), nu = ps.map(x => { const p = limpio(x), cta = S.dueno[p] || (x.startsWith("COPIA:") ? otra : g.cuenta); S.dueno[p] ||= cta; return { p, cta, art: S.art.nombre, color: g.color, t }; });
  const habia = S.porta.length, sacar = new Set(nu.map(x => x.p)); S.porta = [...nu, ...S.porta.filter(x => !sacar.has(x.p))].slice(0, MAXP); guardarPorta(); guardarPend();
  if (!habia && $(".mas")) pintarMuro();                                                               // aparece "Pegar"
  avisar(`${ps.length === 1 ? "Foto copiada" : `${ps.length} fotos copiadas`}. Andá a otro color o artículo y tocá el +.`, "v");
  firmarTodas(S.porta.map(x => x.p)).then(() => {                                         // la misma foto copiada de otra publicación: queda una sola
    const l = []; for (const x of S.porta) if (!l.some(y => misma(S.firmas.get(x.p), S.firmas.get(y.p)))) l.push(x);
    if (l.length < S.porta.length && !pila.length) { S.porta = l; guardarPorta(); }
  });
}
const guardarPorta = () => { LS.set("porta", S.porta); guardarSrc(); };
const cuadro = (p, k, n) => `<button class="foto el ${n ? "si" : ""}" data-e="${k}" aria-pressed="${!!n}" aria-label="Foto ${k + 1}"><img alt="" loading="lazy" draggable="false" src="${esc(mini(p))}">${n ? `<i>${n}</i>` : ""}</button>`;
/** Marca y desmarca sin volver a dibujar las imágenes. */
function marcar(v, sel) { $$("[data-e]", v).forEach(b => { const n = sel.indexOf(+b.dataset.e) + 1; b.classList.toggle("si", !!n); b.setAttribute("aria-pressed", !!n); let i = $("i", b); if (n) { if (!i) b.append(i = document.createElement("i")); i.textContent = n; } else i?.remove(); }); }
/** Elegir una o varias fotos de una publicación, para copiarlas o sacarlas. */
function elegirCopiar(g) {
  const f = fotosDe(g); let sel = f.length === 1 ? [0] : [];
  const v = hoja(`${cabHoja("Elegir fotos", "Tocá las que querés copiar o sacar.")}<div class="grid">${f.map((p, i) => cuadro(p, i, 0)).join("")}</div><div class="fin"><button class="b" id="todas">Todas</button>${g.cola ? "" : `<button class="b r" id="quitar"></button>`}<button class="b a" id="ok"></button></div>`);
  const ver = () => { marcar(v, sel); $("#ok", v).textContent = sel.length ? `Copiar ${sel.length}` : "Copiar"; $("#ok", v).disabled = !sel.length; $("#todas", v).textContent = sel.length === f.length ? "Ninguna" : "Todas"; const s = $("#quitar", v); if (s) { s.textContent = sel.length ? `Sacar ${sel.length}` : "Sacar"; s.disabled = !sel.length || sel.length === f.length; s.title = sel.length === f.length ? "Tiene que quedar al menos una foto" : ""; } $(".sub", v).textContent = sel.length === f.length && f.length > 1 ? "Para sacar, dejá al menos una sin elegir." : "Tocá las que querés copiar o sacar."; }; ver();
  v.addEventListener("click", async e => {
    const b = e.target.closest("[data-e]"); if (b) { const i = +b.dataset.e; sel = sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i]; ver(); }
    if (e.target.closest("#todas")) { sel = sel.length === f.length ? [] : f.map((_, i) => i); ver(); }
    if (e.target.closest("#ok")) { const ps = sel.map(i => f[i]); await cerrar(); copiar(g, ps); }
    if (e.target.closest("#quitar")) { const n = sel.length, fuera = new Set(sel.map(i => f[i])); await cerrar(); paso(); cambiar(g, fotosDe(g).filter(p => !fuera.has(p))); avisar(`${plural(n, "foto sacada", "fotos sacadas")}. Falta Guardar.`, "", true); }
  });
}
/** Agregar: subir del teléfono o pegar de las copiadas. */
function agregar(g) {
  S.para = g.clave; if (!S.porta.length) return $("#archivo").click();
  let sel = S.porta.length === 1 ? [0] : [], pos = null; const v = hoja("");
  const dib = () => {
    const l = S.porta, tr = []; l.forEach((x, i) => { const u = tr.at(-1); u && u.art === x.art && u.color === x.color ? u.is.push(i) : tr.push({ art: x.art, color: x.color, is: [i] }); });
    $(".hoja", v).innerHTML = `${cabHoja("Agregar fotos", `${g.cuenta} · ${esc(g.color)} · Talle ${esc(g.talles)}`)}<button class="b x" id="tel">${ic("tel")}Subir del teléfono</button>
      <div class="tit2"><b>Copiadas</b><button class="lk" id="sacar">Sacar elegidas</button><button class="lk" id="vaciar">Vaciar</button></div>
      ${tr.map((u, k) => `<div class="tramo"><span>${esc(u.art)} · ${esc(u.color)}</span>${u.is.length > 1 ? `<button class="lk" data-tr="${u.is.join()}">Todas</button>` : ""}</div><div class="grid">${u.is.map(i => cuadro(l[i].p, i, 0)).join("")}</div>`).join("")}
      <div class="fin col2"><div class="seg"><button data-pos="" >Al final</button><button data-pos="0">Al principio</button></div><button class="b a x" data-ir="aca"></button><div class="par"><button class="b" data-ir="color">En todo ${esc(g.color)}</button><button class="b" data-ir="todo">En todo el artículo</button></div></div>`; ver(); };
  const ver = () => { marcar(v, sel); $$("[data-ir]", v).forEach(b => b.disabled = !sel.length); $("[data-ir=aca]", v).textContent = sel.length ? `Poner ${sel.length} acá` : "Elegí las fotos"; $("#sacar", v).hidden = !sel.length; $$("[data-pos]", v).forEach(b => b.classList.toggle("on", b.dataset.pos === (pos === null ? "" : "0"))); };
  dib();
  v.addEventListener("click", async e => {
    const q = s => e.target.closest(s), b = q("[data-e]"), t = q("[data-tr]"), o = q("[data-pos]"), ir = q("[data-ir]");
    if (b) { const i = +b.dataset.e; sel = sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i]; ver(); }
    else if (t) { const is = t.dataset.tr.split(",").map(Number), ya = is.every(i => sel.includes(i)); sel = ya ? sel.filter(i => !is.includes(i)) : [...sel, ...is.filter(i => !sel.includes(i))]; ver(); }
    else if (o) { pos = o.dataset.pos === "" ? null : 0; ver(); }
    else if (q("#tel")) { $("#archivo").click(); history.back(); }
    else if (q("#sacar") || q("#vaciar")) { S.porta = q("#vaciar") ? [] : S.porta.filter((_, i) => !sel.includes(i)); sel = []; guardarPorta(); if (S.porta.length) dib(); else { await cerrar(); pintarMuro(); } }
    else if (ir) { const ps = sel.map(i => S.porta[i].p), que = ir.dataset.ir; await cerrar(); ponerEn(g, ps, pos, que, true); }
  });
}

// ── subir del teléfono ──
async function achicar(file, nom = `“${file.name}”`) {
  let im; try { im = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error(`No pude abrir ${nom}. Probá con una foto JPG o PNG.`); }
  const e = Math.min(1, 1920 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * e); c.height = Math.round(im.height * e);
  if (Math.max(im.width, im.height) < 500) throw new Error("Esa foto es muy chica: Mercado Libre pide 500 píxeles o más.");
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); im.close();
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("No pude preparar la foto")), "image/jpeg", .92));
}
$("#archivo").onchange = async e => {
  const fs = [...e.target.files], cl = S.para, art = S.art; e.target.value = ""; let g = G.get(cl); if (!g || !fs.length) return;
  const max = tope(g.cuenta); if (fotosDe(g).length + fs.length > max) return avisar(`Entran hasta ${max} fotos: acá podés agregar ${Math.max(0, max - fotosDe(g).length)}.`, "m");
  const marca = d => { S.subiendo.set(cl, Math.max(0, (S.subiendo.get(cl) || 0) + d)); if (G.has(cl)) repintar(G.get(cl)); }; marca(fs.length);
  const ids = new Array(fs.length); let mal = "";
  await tandas(fs.map((f, i) => [f, i]), 2, async ([f, i]) => { try { const b = await achicar(f), d = await api("/subir", b, { crudo: true }); await subida(d, b); ids[i] = d; } catch (x) { mal = x.message; } });
  S.subiendo.delete(cl); const ok = ids.filter(Boolean);
  if (S.art === art || S.art?.nombre === art.nombre) { g = gruposDe(S.art, g.color).find(x => x.clave === cl) || g; if (ok.length) { paso(); ponerFotos(g, [...fotosDe(g), ...ok.map(d => d[g.cuenta] || d.Mikra)]); } if (G.has(cl)) repintar(G.get(cl)); guardarPend(); pintarCols(); }
  else if (ok.length) mal = "Cambiaste de artículo mientras subía: esas fotos no quedaron puestas.";
  mal ? avisar(mal, "m") : avisar(`${plural(ok.length, "foto agregada", "fotos agregadas")} al final. Arrastrala a su lugar.`, "v");
};

// ── guardar ──
/** Qué le cambia a una publicación, dicho en palabras. */
function queCambia(d) {
  const en = d.fotos.filter(p => !d.orig.includes(p)).length, sa = d.orig.filter(p => !d.fotos.includes(p)).length, r = [];
  if (en) r.push([en === 1 ? "Entra 1 foto" : `Entran ${en} fotos`, "v"]); if (sa) r.push([sa === 1 ? "Sale 1 foto" : `Salen ${sa} fotos`, "r"]);
  if (d.orig.length && d.fotos[0] !== d.orig[0]) r.push(["Cambia la portada", "a"]); else if (!igualL(d.fotos.filter(p => d.orig.includes(p)), d.orig.filter(p => d.fotos.includes(p)))) r.push(["Cambia el orden", "a"]);
  return r;
}
function revisar() {
  const ds = [...S.pend.values()].filter(d => d.fotos.length && d.fotos.length <= tope(d.cuenta)), no = S.pend.size - ds.length; if (!ds.length) return avisar("Cada publicación tiene que quedar con al menos una foto (hasta 12 en Mercado Libre)", "m");
  const f = (d, i) => `<label class="g2"><span class="l"><input type="checkbox" checked data-i="${i}"><span><b>${esc(d.color)}</b><br>${chapa(d.cuenta)}${nombreDe(d)}${d.talles ? ` · Talle ${esc(d.talles)}` : ""}<span class="qs">${queCambia(d).map(([t, k]) => `<span class="q ${k}">${t}</span>`).join("")}</span></span></span>
    <span class="tira">${d.fotos.map(p => `<img alt="" loading="lazy" class="${d.orig.includes(p) ? "" : "nu"}" src="${esc(mini(p))}">`).join("")}${d.orig.filter(p => !d.fotos.includes(p)).map(p => `<img alt="" loading="lazy" class="sa" src="${esc(mini(p))}">`).join("")}</span></label>`;
  const arts = [...new Set(ds.map(d => d.articulo))];
  const v = hoja(`${cabHoja("Así van a quedar", `Borde verde: foto que entra. Rojo: foto que sale.${no ? ` ${no} quedan afuera por la cantidad de fotos.` : ""}`)}${arts.map(a => { const n = ds.filter(d => d.articulo === a).length; return `<div class="tit2 ga"><b>${esc(a)}</b><span>${plural(n, "publicación", "publicaciones")}</span></div>` + ds.map((d, i) => d.articulo === a ? f(d, i) : "").join(""); }).join("")}<button class="b r x" id="desc">Descartar todos los cambios</button><div class="fin"><button class="b v" id="ok"></button></div>`);
  const cuenta = () => { const n = $$("input:checked", v).length; const c = new Set($$("input:checked", v).map(i => ds[+i.dataset.i].cuenta === TN ? "Tienda Nube" : "Mercado Libre")); $("#ok", v).textContent = `Guardar ${n}${c.size ? " en " + (c.size > 1 ? "ML y Tienda Nube" : [...c][0]) : ""}`; $("#ok", v).disabled = !n; }; cuenta(); v.onchange = cuenta;
  $("#desc", v).onclick = async () => { await cerrar(); paso(); S.pend.clear(); if (S.art) { pintarMuro(); pintarCols(); } guardarPend(); avisar("Cambios descartados", "", !!S.art); };
  $("#ok", v).onclick = async () => {
    const b = $("#ok", v), el = $$("input:checked", v).map(i => ds[+i.dataset.i]); b.disabled = true; b.textContent = "Mandando…"; const hechos = [];
    try {
      const arts = Map.groupBy ? Map.groupBy(el, d => d.articulo) : el.reduce((m, d) => m.set(d.articulo, [...(m.get(d.articulo) || []), d]), new Map());
      for (const [articulo, gs] of arts) for (let i = 0; i < gs.length; i += 600) { const t = gs.slice(i, i + 600); await api("/guardar", { articulo, grupos: t.map(({ cuenta, mlas, vars, orig, fotos, color }) => ({ cuenta, mlas, vars, orig, fotos, color, ...(cuenta === TN ? { origen: Object.fromEntries(fotos.filter(p => esTN(p) && !orig.includes(p)).map(p => [p, S.src[p]])) } : {}) })) }, { unaVez: true }); hechos.push(...t); }
    } catch (e) { avisar(e.message, "m"); }
    for (const d of hechos) { S.pend.delete(d.clave); for (const m of d.mlas) { const it = S.items.get(m); if (!it) continue; it.cola = 1; it.t = 0; if (d.vars) it.vars.forEach(x => { if ((d.vars[m] || []).includes(x.id)) x.pics = [...d.fotos]; }); else it.pics = [...d.fotos]; } }
    if (hechos.length) { S.pasos = []; guardarPend(); if (S.art) { pintarMuro(); pintarCols(); } await cerrar(); avisar("Mandado. Podés seguir o cerrar la app: se guarda igual.", "v"); mirar(true); } else cuenta();
  };
}
let _mira = null, _antes = new Set();
/** Sigue la cola del servidor mientras haya algo guardándose. */
async function mirar(ya) {
  clearTimeout(_mira); if (!LS.get("sesion")) return;
  try {
    const d = await api("/cambios"); S.cambios = d.lotes; const act = new Set(d.lotes.filter(l => l.n.cola || l.n.haciendo).map(l => l.id)), fin = [...(ya ? [] : _antes)].filter(i => !act.has(i)); _antes = act;
    for (const l of d.lotes.filter(l => fin.includes(l.id))) {
      const e = l.n.error || 0, o = l.n.ok || 0; avisar(e ? `${l.articulo}: ${o} guardadas, ${e} con error. Miralo en la campana.` : `${l.articulo}: ${l.deshace ? "volvió como estaba" : "guardado"} (${plural(o, "publicación", "publicaciones")})`, e ? "m" : "v");
      l.mlas.forEach(m => { const i = S.items.get(m); if (i) i.t = 0; });
    }
    if (fin.length && S.art) verColor(S.color, true);
    pintarBarra(); pintarCambios(); if (act.size) _mira = setTimeout(mirar, 2500);
  } catch (e) { _mira = setTimeout(mirar, 8000); }
}
let hojaC = null;
function pintarCambios() {
  if (!hojaC) return; const c = $("#lc", hojaC); if (!c) return;
  c.innerHTML = S.cambios.map(l => { const n = l.n, t = l.mlas.length, h = (n.ok || 0) + (n.error || 0), act = n.cola || n.haciendo, f = new Date(l.t);
    return `<div class="lote"><b>${esc(l.articulo)}</b> · ${esc(l.colores)}<div class="n">${f.toLocaleDateString("es-AR", { day: "numeric", month: "numeric" })} ${f.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}${l.deshace ? " · Volver atrás" : ""}</div>
    ${act ? `<progress max="${t}" value="${h}"></progress>` : ""}<div class="e ${act ? "a" : n.error ? "r" : "v"}">${act ? `Guardando… ${h} de ${t}` : n.error ? `${n.ok || 0} guardadas, ${n.error} con error` : `Guardado en ${plural(t, "publicación", "publicaciones")}`}${l.deshecho ? " · deshecho" : ""}</div>
    ${l.errores.slice(0, 5).map(e => `<p>${esc(S.items.get(e.mla)?.nombre || e.mla)}: ${esc(e.det)}</p>`).join("")}${act ? "" : `<div class="pie">${n.error ? `<button class="b" data-a="reint" data-l="${l.id}">Reintentar</button>` : ""}${n.ok && !l.deshecho ? `<button class="b" data-a="desha" data-l="${l.id}">${ic("atras")}Deshacer</button>` : ""}</div>`}</div>`; }).join("") || `<p class="nada">Todavía no guardaste nada desde la app.</p>`;
  S.visto = Math.max(S.visto, ...S.cambios.map(l => l.id), 0); LS.set("visto", S.visto);
}

// ── arrastrar para ordenar (mantener apretado con el dedo; con el mouse, directo) ──
let D = null;
document.addEventListener("pointerdown", e => {
  const f = e.target.closest(".foto[data-p]"); if (!f || e.button || D) return; const g = G.get(f.closest(".card").dataset.g); if (!g || g.cola) return;
  D = { id: e.pointerId, f, g, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, tocar: e.pointerType !== "mouse" };
  if (D.tocar) D.t = setTimeout(levantar, 230);
});
function levantar() {
  if (!D || D.v) return; const r = D.f.getBoundingClientRect(); D.grid = D.f.parentNode; D.dx = D.x - r.left; D.dy = D.y - r.top; S.arr = true;
  D.v = document.createElement("div"); D.v.className = "vuela"; D.v.style.width = r.width + "px"; D.v.style.height = r.height + "px"; D.v.append(D.f.querySelector("img").cloneNode()); document.body.append(D.v);
  D.f.classList.add("hue"); navigator.vibrate?.(12); try { D.f.setPointerCapture(D.id); } catch {} D.raf = requestAnimationFrame(seguir);
}
function seguir() {
  if (!D?.v) return; D.v.style.transform = `translate(${D.cx - D.dx}px,${D.cy - D.dy - (D.tocar ? 14 : 0)}px) scale(${D.tocar ? 1.3 : 1.08})`;
  const b = 90, h = innerHeight; if (D.cy < b + 60) scrollBy(0, -9); else if (D.cy > h - b) scrollBy(0, 9);
  const ts = $$(".foto[data-p]", D.grid); let mejor = null, dm = 1e9;
  for (const t of ts) { const r = t.getBoundingClientRect(), d = Math.hypot(D.cx - r.left - r.width / 2, D.cy - r.top - r.height / 2); if (d < dm) { dm = d; mejor = t; } }
  if (mejor && mejor !== D.f && performance.now() - (D.ult || 0) > 130) {
    D.ult = performance.now(); const pos = new Map(ts.map(t => [t, t.getBoundingClientRect()]));
    if (ts.indexOf(mejor) > ts.indexOf(D.f)) mejor.after(D.f); else mejor.before(D.f);
    const n = $$(".foto[data-p]", D.grid); n.forEach((t, i) => { t.querySelector("i").textContent = nro(i); const a = pos.get(t), z = t.getBoundingClientRect(); if (t !== D.f && (a.left !== z.left || a.top !== z.top)) t.animate([{ transform: `translate(${a.left - z.left}px,${a.top - z.top}px)` }, { transform: "none" }], { duration: 170, easing: "ease-out" }); });
  }
  D.raf = requestAnimationFrame(seguir);
}
document.addEventListener("pointermove", e => {
  if (!D || e.pointerId !== D.id) return; D.cx = e.clientX; D.cy = e.clientY; if (D.v) return;
  if (Math.hypot(D.cx - D.x, D.cy - D.y) > (D.tocar ? 10 : 5)) { if (D.tocar) soltar(false); else levantar(); }
});
document.addEventListener("touchmove", e => { if (D?.v) e.preventDefault(); }, { passive: false });
document.addEventListener("contextmenu", e => { if (e.target.closest(".foto")) e.preventDefault(); });
let _noClic = 0;
function soltar(poner) {
  const d = D; D = null; if (!d) return; clearTimeout(d.t); cancelAnimationFrame(d.raf); if (!d.v) return; _noClic = Date.now() + 350; d.v.remove(); d.f.classList.remove("hue"); S.arr = false;
  const f = $$(".foto[data-p]", d.grid).map(t => t.dataset.p); if (poner && !igualL(f, fotosDe(d.g))) { paso(); cambiar(d.g, f); } else repintar(d.g);
  if (S.luego) { S.luego = false; pintarMuro(); }
}
document.addEventListener("pointerup", e => { if (D && e.pointerId === D.id) soltar(true); });
document.addEventListener("pointercancel", e => { if (D && e.pointerId === D.id) soltar(false); });

// ── toques ──
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b) return; if (Date.now() < _noClic) return e.preventDefault();
  const a = b.dataset.a, g = G.get(b.closest(".card")?.dataset.g);
  if (a === "instalar") return instalar();
  if (a === "abrir") abrir(b.dataset.k); else if (a === "volver" || a === "cerrar") history.back(); else if (a === "color") verColor(b.dataset.c); else if (a === "vercolores") elegirColor();
  else if (a === "foto") verFoto(g, b.dataset.p); else if (a === "agregar") agregar(g); else if (a === "copiar") elegirCopiar(g);
  else if (a === "descartar") { paso(); cambiar(g, g.orig); } else if (a === "igualar") pedirIgualar(g);
  else if (a === "ver") { if (S.ver === b.dataset.v) return; S.ver = b.dataset.v; LS.set("ver", S.ver); pintarVer(); if (S.full) { S.art = filtrar(S.full); const cs = coloresDe(S.art); verColor(S.color === "*" || cs.some(c => c[0] === S.color) ? S.color : cs[0]?.[0] || "*"); } }
  else if (a === "tam") { S.tam = S.tam >= 6 ? 4 : S.tam + 1; LS.set("tam", S.tam); pintarVer(); }
  else if (a === "paso") volverPaso(); else if (a === "revisar") revisar();
  else if (a === "releer") { avisar("Actualizando…"); const k = S.k; try { const d = await api("/articulo?k=" + encodeURIComponent(k)); DB.poner("arts", [[k, d.a]]); if (S.k === k) { S.full = d.a; S.art = filtrar(d.a); } } catch (x) { avisar(x.message, "m"); return; } if (S.k !== k) return; await verColor(S.color, true); avisar("Todo al día", "v"); }
  else if (a === "borrarq") { S.q = $("#q").value = ""; pintarLista(); $("#q").focus(); } else if (a === "verclave") { const c = $("#clave"); c.type = c.type === "password" ? "text" : "password"; }
  else if (a === "cambios") { hojaC = hoja(`${cabHoja("Cambios mandados", "Deshacer vuelve a las fotos que había antes de ese guardado.")}<div id="lc"></div>`, () => { hojaC = null; pintarBarra(); }); pintarCambios(); mirar(); }
  else if (a === "desha") { if (await preguntar("¿Volver atrás?", "Esas publicaciones vuelven a las fotos que tenían antes de este guardado.", "Sí, deshacer")) try { await api("/deshacer", { lote: +b.dataset.l }, { unaVez: true }); mirar(true); } catch (x) { avisar(x.message, "m"); } }
  else if (a === "reint") try { await api("/reintentar", { lote: +b.dataset.l }, { unaVez: true }); mirar(true); } catch (x) { avisar(x.message, "m"); }
  else if (a === "salir") { if (await preguntar("¿Salir de la app?", S.pend.size ? "Lo que tenés sin guardar en este teléfono se pierde." : "Para volver a entrar vas a necesitar la clave.", "Salir", "r")) { try { await api("/salir", {}); } catch {} for (const k of ["sesion", "pend", "arts", "rec", "copias", "porta", "src"]) LS.del(k); S.pend.clear(); S.porta = []; S.arts = []; S.tArts = 0; S.items.clear(); DB.vaciar(); login(); } }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && LS.get("sesion") && !S.arr) { mirar(); if (S.art && !pila.length) verColor(S.color, true); } });
addEventListener("keydown", e => { if (/^Arrow(Left|Right)$/.test(e.key) && e.target.tagName !== "INPUT") pila.at(-1)?.v.irA?.(e.key === "ArrowLeft" ? -1 : 1); if (e.key === "Escape" && pila.length) history.back(); if ((e.ctrlKey || e.metaKey) && e.key === "z" && S.pasos.length && !pila.length && e.target.tagName !== "INPUT") $("[data-a=paso]")?.click(); });

// ── arranque ──
S.pend = new Map(LS.get("pend", [])); S.copias = LS.get("copias", {}); S.porta = LS.get("porta", []); S.visto = LS.get("visto", 0); S.src = LS.get("src", {}); S.ver = LS.get("ver", "todo"); S.tam = [4, 5, 6].includes(LS.get("tam")) ? LS.get("tam") : 5;
for (const [k, v] of Object.entries(S.copias)) S.dueno[v] = k.split("|")[0];
for (const x of S.porta) S.dueno[x.p] ||= x.cta;                                          // de qué cuenta es cada copiada
history.replaceState({}, "");
if (LS.get("sesion")) { inicio(); mirar(); } else login();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
