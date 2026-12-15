"use strict";
const $ = s => document.querySelector(s);
const esc = s => (s == null ? "" : String(s)).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const S = { tab: "list", all: [], counties: {}, rows: [], meta: null, src: null, geo: null, shown: 200, month: null, day: null, cnt: {} };
const PAGE = 200;
const th = localStorage.getItem("gs-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
document.documentElement.dataset.theme = th;
$("#theme").onclick = () => { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; localStorage.setItem("gs-theme", t); };
const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "#";
const fmtTime = e => { if (!e.h) return e.e ? "multi-day" : "time n/a"; const [h, m] = e.h.split(":").map(Number); return ((h % 12) || 12) + ":" + String(m).padStart(2, "0") + (h < 12 ? " AM" : " PM"); };
const fmtDay = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });
const cname = f => (S.counties[f] || f) + " County";

function card(e) {
  const where = [e.v, e.c, cname(e.f)].filter(Boolean).join(" · ");
  const b = (e.st ? '<span class="badge b-' + esc(e.st) + '">' + esc(e.st) + "</span>" : "") + (e.o ? '<span class="badge">online</span>' : "");
  return '<div class="ev"><div class="time">' + esc(fmtTime(e)) + '</div><div><div class="title"><a class="t" href="' + esc(safeUrl(e.u)) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(e.t) +
    '</a></div><div class="meta">' + esc(where) + " · " + esc(e.k || "") + '</div><div>' + b + '<span class="src">source: ' + esc((e.s || []).join(", ")) + "</span></div></div></div>";
}
function grouped(rows) {
  let out = "", cur = null;
  for (const e of rows) { if (e.d !== cur) { cur = e.d; out += '<div class="day">' + esc(fmtDay(cur)) + "</div>"; } out += card(e); }
  return out;
}
function filtered(ignoreDate) {
  const q = $("#q").value.trim().toLowerCase().split(/\s+/).filter(Boolean), cty = $("#county").value, cat = $("#category").value, from = $("#from").value;
  return S.all.filter(e => (!cty || e.f === cty) && (!cat || e.k === cat) && (ignoreDate || !from || e.d >= from) && q.every(t => e._h.includes(t)));
}
function render() {
  S.rows = filtered(S.tab === "calendar");
  $("#count").textContent = S.rows.length.toLocaleString() + " of " + S.all.length.toLocaleString() + " upcoming events match";
  ({ list: rList, calendar: rCal, map: rMap, about: rAbout })[S.tab]();
}
function rList() {
  const rows = S.rows.slice(0, S.shown);
  $("#main").innerHTML = (rows.length ? grouped(rows) : '<div class="empty">No events match these filters. A county with no events may simply have no machine-readable source; that is a coverage gap, not evidence of no events.</div>') +
    (S.rows.length > S.shown ? '<button class="more" id="more">Show more (' + (S.rows.length - S.shown).toLocaleString() + " left)</button>" : "");
  const m = $("#more"); if (m) m.onclick = () => { S.shown += PAGE; rList(); };
}
function rCal() {
  const cnt = {}; for (const e of S.rows) cnt[e.d] = (cnt[e.d] || 0) + 1;
  if (!S.month) { S.month = new Date(); S.month.setDate(1); }
  const y = S.month.getFullYear(), mo = S.month.getMonth(), first = new Date(y, mo, 1), start = new Date(y, mo, 1 - first.getDay());
  let cells = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    cells += '<button class="cell' + (d.getMonth() !== mo ? " off" : "") + (S.day === iso ? " sel" : "") + '" data-d="' + iso + '"><span class="d">' + d.getDate() + '</span><span class="n">' + (cnt[iso] || "") + "</span></button>";
  }
  const dows = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(x => '<div class="dow">' + x + "</div>").join("");
  const day = S.day ? S.rows.filter(e => e.d === S.day || (e.e && e.d <= S.day && e.e >= S.day && false)) : [];
  $("#main").innerHTML = '<div class="calhead"><button id="pm">◀</button><strong>' + esc(S.month.toLocaleDateString("en-US", { month: "long", year: "numeric" })) + '</strong><button id="nm">▶</button></div><div class="cal">' + dows + cells + "</div>" +
    (S.day ? '<div class="day">' + esc(fmtDay(S.day)) + " — " + day.length + " event(s)</div>" + day.map(card).join("") : '<p class="meta">Select a day to list its events.</p>');
  $("#pm").onclick = () => { S.month = new Date(y, mo - 1, 1); rCal(); }; $("#nm").onclick = () => { S.month = new Date(y, mo + 1, 1); rCal(); };
  document.querySelectorAll(".cell").forEach(c => c.onclick = () => { S.day = c.dataset.d; rCal(); });
}
function path(coords, pr) { return coords.map(r => "M" + r.map(p => pr(p).join(",")).join("L") + "Z").join(""); }
function rMap() {
  const cnt = {}; for (const e of S.rows) cnt[e.f] = (cnt[e.f] || 0) + 1;
  const mx = Math.max(1, ...Object.values(cnt)), k = Math.cos(32.7 * Math.PI / 180), W = 900, minx = -85.7, maxx = -80.8, miny = 30.3, maxy = 35.05;
  const sc = W / ((maxx - minx) * k), H = Math.round((maxy - miny) * sc);
  const pr = p => [((p[0] - minx) * k * sc).toFixed(1), ((maxy - p[1]) * sc).toFixed(1)];
  const paths = S.geo.features.map(f => {
    const g = f.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates, n = cnt[f.properties.fips] || 0;
    const fill = n ? "color-mix(in srgb, var(--acc) " + Math.round(20 + 80 * Math.log(1 + n) / Math.log(1 + mx)) + "%, var(--card))" : "var(--chip)";
    return '<path data-f="' + esc(f.properties.fips) + '" fill="' + fill + '" d="' + polys.map(p => path(p, pr)).join("") + '"><title>' + esc(f.properties.name + " County: " + n + " upcoming events") + "</title></path>";
  }).join("");
  $("#main").innerHTML = '<div class="legend">Shaded by number of upcoming events matching the filters (log scale). Grey = none in this snapshot (a coverage gap, not proof of no events). Click a county to filter.</div><svg class="map" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Georgia counties map">' + paths + "</svg>";
  document.querySelectorAll("svg.map path").forEach(p => p.onclick = () => { $("#county").value = p.dataset.f; S.tab = "list"; setTab(); });
}
function rAbout() {
  const m = S.meta, p = S.src.publishers;
  $("#main").innerHTML = '<div class="about"><h3>About this snapshot</h3><p>' + esc(S.src.rule) + "</p><p>Generated " + esc(new Date(m.generated_at).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" })) +
    " ET. " + m.event_count.toLocaleString() + " upcoming events across " + m.county_count + " of 159 Georgia counties, from " + m.publisher_count + " publishers.</p><p>Many counties have no machine-readable public calendar and show nothing here.</p><h3>Publishers</h3><div class='tablewrap'><table><tr><th>Publisher</th><th>Events</th></tr>" +
    p.map(x => "<tr><td>" + (x.url ? '<a href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(x.name) + "</a>" : esc(x.name)) + "</td><td>" + x.events + "</td></tr>").join("") + "</table></div></div>";
}
function setTab() {
  S.shown = PAGE;
  document.querySelectorAll("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
  $("#filters").style.display = S.tab === "about" ? "none" : "";
  history.replaceState(null, "", "#" + S.tab); render();
}
async function init() {
  try {
    const [ev, src, meta, geo] = await Promise.all(["events", "sources", "meta", "counties"].map(n => fetch("data/" + n + (n === "counties" ? ".geojson" : ".json")).then(r => { if (!r.ok) throw new Error(n + " HTTP " + r.status); return r.json(); })));
    S.counties = ev.counties; S.src = src; S.meta = meta; S.geo = geo;
    S.all = ev.events.map(e => (e._h = [e.t, e.v, e.c, S.counties[e.f], S.counties[e.f] && "county", e.k].filter(Boolean).join(" ").toLowerCase(), e));
    $("#fresh").textContent = "Snapshot " + new Date(meta.generated_at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";
    const used = new Set(S.all.map(e => e.f)), cats = [...new Set(S.all.map(e => e.k).filter(Boolean))].sort();
    $("#county").innerHTML += Object.entries(S.counties).filter(([f]) => used.has(f)).sort((a, b) => a[1].localeCompare(b[1])).map(([f, n]) => '<option value="' + esc(f) + '">' + esc(n) + "</option>").join("");
    $("#category").innerHTML += cats.map(c => '<option>' + esc(c) + "</option>").join("");
    const h = location.hash.slice(1); if (["list", "calendar", "map", "about"].includes(h)) S.tab = h;
    let t; $("#q").oninput = () => { clearTimeout(t); t = setTimeout(() => { S.shown = PAGE; render(); }, 150); };
    for (const id of ["#county", "#category", "#from"]) $(id).onchange = () => { S.shown = PAGE; render(); };
    $("#reset").onclick = () => { $("#q").value = ""; $("#county").value = ""; $("#category").value = ""; $("#from").value = ""; S.day = null; S.shown = PAGE; render(); };
    document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; setTab(); });
    setTab();
  } catch (err) { $("#main").innerHTML = '<div class="empty">Could not load snapshot data: ' + esc(err.message) + "</div>"; }
}
init();
