(() => {
  'use strict';

  const STORE_KEY = 'bauprogramm-efh-v1';
  const UI_KEY = 'bauprogramm-efh-ui-v1';
  const PALETTE = ['#2563eb', '#ea580c', '#0d9488', '#dc2626', '#7c3aed', '#ca8a04', '#059669', '#db2777',
    '#0891b2', '#65a30d', '#9333ea', '#b45309', '#475569', '#e11d48', '#4f46e5', '#15803d'];
  const LABEL_W = 320;

  // ---------------------------------------------------------------- Datum (Tageszahlen in UTC)
  const DAY = 86400000;
  const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const toDay = (s) => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
  const fromDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const dow = (n) => (((n + 4) % 7) + 7) % 7; // 0 = Sonntag
  // Gesetzliche Feiertage Kanton Luzern (für jedes Jahr berechnet) – keine Arbeitstage
  const holidayCache = new Map();
  function easterDay(y) { // Gauss/Meeus, gregorianisch
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return Math.round(Date.UTC(y, month - 1, day) / DAY);
  }
  function holidaysOfYear(y) {
    if (!holidayCache.has(y)) {
      const fix = (m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
      const e = easterDay(y);
      holidayCache.set(y, new Map([
        [fix(1, 1), 'Neujahr'], [fix(1, 2), 'Berchtoldstag'], [e - 2, 'Karfreitag'], [e + 1, 'Ostermontag'],
        [e + 39, 'Auffahrt'], [e + 50, 'Pfingstmontag'], [e + 60, 'Fronleichnam'], [fix(8, 1), 'Bundesfeier'],
        [fix(8, 15), 'Mariä Himmelfahrt'], [fix(11, 1), 'Allerheiligen'], [fix(12, 8), 'Mariä Empfängnis'],
        [fix(12, 25), 'Weihnachten'], [fix(12, 26), 'Stephanstag'],
      ]));
    }
    return holidayCache.get(y);
  }
  const holidayName = (n) => holidaysOfYear(new Date(n * DAY).getUTCFullYear()).get(n) || null;
  const isWeekend = (n) => { const w = dow(n); return w === 0 || w === 6; };
  const isWork = (n) => !isWeekend(n) && !holidayName(n);
  const nextWork = (n) => { while (!isWork(n)) n++; return n; };
  const endOf = (s, dur) => { let d = nextWork(s), c = 1; while (c < dur) { d++; if (isWork(d)) c++; } return d; };
  const workdaysBetween = (a, b) => { let c = 0; for (let d = a; d <= b; d++) if (isWork(d)) c++; return c; };
  const mondayOf = (n) => n - ((dow(n) + 6) % 7);
  const todayDay = () => { const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
  const dmy = (n) => { const d = new Date(n * DAY); return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`; };
  const fmt = (n) => `${WD[dow(n)]} ${dmy(n)}`;
  function isoWeek(n) {
    const d = new Date(n * DAY);
    d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
    const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((d - jan4) / DAY - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  }

  // ---------------------------------------------------------------- Hilfsfunktionen
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const collator = new Intl.Collator('de-CH');
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('show'), 2200);
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------------------------------------------------------------- Zustand
  function fromSeed(seed) {
    return {
      version: 1,
      projectStart: fromDay(mondayOf(todayDay()) + 7),
      rooms: [...seed.rooms],
      trades: seed.trades.map((name, i) => ({ name, color: PALETTE[i % PALETTE.length] })),
      tasks: seed.tasks.map((t, i) => ({ id: 't' + (i + 1), room: t.room, trade: t.trade, title: t.title, duration: 1, start: null, note: '', done: false })),
      seq: seed.tasks.length + 1,
    };
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(STORE_KEY)); if (s && Array.isArray(s.tasks)) return s; } catch { /* leer */ }
    return null;
  }
  const defaultUI = () => ({ view: 'gantt', groupBy: 'room', dw: 26, hiddenTrades: [], room: '', search: '', status: 'all', collapsed: [], sort: { key: 'start', dir: 1 }, showRoomOverlap: true });

  const EMPTY_SEED = { rooms: [], trades: [], tasks: [] };
  const seedData = () => window.SEED || EMPTY_SEED;
  let state = load() || fromSeed(seedData());
  let ui = Object.assign(defaultUI(), (() => { try { return JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch { return {}; } })());
  const undoStack = [], redoStack = [];

  const FS = window.FileStore;
  const save = () => { localStorage.setItem(STORE_KEY, JSON.stringify(state)); FS.save(state); };
  /** Stand aus der Datendatei übernehmen (ohne zurückzuschreiben). */
  function loadState(data, msg) {
    state = data;
    if (!state.seq) state.seq = state.tasks.reduce((m, t) => Math.max(m, parseInt(String(t.id).slice(1), 10) || 0), 0) + 1;
    normalize();
    undoStack.length = 0; redoStack.length = 0;
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    render();
    if (msg) toast(msg);
  }
  const saveUI = () => localStorage.setItem(UI_KEY, JSON.stringify(ui));

  function normalize() {
    for (const t of state.tasks) {
      t.duration = Math.max(1, Math.round(Number(t.duration) || 1));
      if (t.start) t.start = fromDay(nextWork(toDay(t.start)));
      if (t.room && !state.rooms.includes(t.room)) state.rooms.push(t.room);
      if (t.trade && !state.trades.some((x) => x.name === t.trade)) state.trades.push({ name: t.trade, color: PALETTE[state.trades.length % PALETTE.length] });
    }
  }
  function commit(fn, msg) {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 200) undoStack.shift();
    redoStack.length = 0;
    fn();
    normalize();
    save();
    render();
    if (msg) toast(msg);
  }
  function undo() {
    if (!undoStack.length) return toast('Nichts rückgängig zu machen');
    redoStack.push(JSON.stringify(state));
    state = JSON.parse(undoStack.pop());
    save(); render(); toast('Rückgängig gemacht');
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(state));
    state = JSON.parse(redoStack.pop());
    save(); render(); toast('Wiederhergestellt');
  }

  const taskById = (id) => state.tasks.find((t) => t.id === id);
  const tradeColor = (name) => (state.trades.find((x) => x.name === name) || {}).color || '#64748b';
  const span = (t) => { if (!t.start) return null; const s = nextWork(toDay(t.start)); return { s, e: endOf(s, t.duration) }; };

  // ---------------------------------------------------------------- Konflikte
  const crewsOf = (name) => Math.max(1, (state.trades.find((x) => x.name === name) || {}).crews || 1);
  /** Räume, in denen ein Handwerker an einem Arbeitstag eingesetzt ist: Map "Handwerker|Tag" -> Set(Räume) */
  function tradeRoomsPerDay(list) {
    const m = new Map();
    for (const { t, sp } of list) {
      for (let d = sp.s; d <= sp.e; d++) {
        if (!isWork(d)) continue;
        const k = t.trade + '|' + d;
        if (!m.has(k)) m.set(k, new Set());
        m.get(k).add(t.room);
      }
    }
    return m;
  }
  function computeConflicts() {
    const list = state.tasks.map((t) => ({ t, sp: span(t) })).filter((x) => x.sp);
    const trade = new Map(), room = new Map(), pairs = [];
    const add = (m, a, b) => { if (!m.has(a)) m.set(a, new Set()); m.get(a).add(b); };
    const perDay = tradeRoomsPerDay(list);
    const overbooked = (t, s, e) => { // mehr Räume als Equipen an einem gemeinsamen Tag?
      for (let d = s; d <= e; d++) { const r = perDay.get(t + '|' + d); if (r && r.size > crewsOf(t)) return true; }
      return false;
    };
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.sp.s > b.sp.e || b.sp.s > a.sp.e) continue;
        if (a.t.trade === b.t.trade) {
          // Gleicher Handwerker im selben Raum = ein Einsatz mit mehreren Arbeiten, keine Doppelbelegung.
          // In verschiedenen Räumen nur ein Konflikt, wenn mehr Räume als Equipen belegt sind.
          if (a.t.room === b.t.room) continue;
          if (!overbooked(a.t.trade, Math.max(a.sp.s, b.sp.s), Math.min(a.sp.e, b.sp.e))) continue;
          add(trade, a.t.id, b.t.id); add(trade, b.t.id, a.t.id);
          pairs.push({ kind: 'trade', a: a.t, b: b.t });
        } else if (a.t.room === b.t.room) {
          add(room, a.t.id, b.t.id); add(room, b.t.id, a.t.id);
          pairs.push({ kind: 'room', a: a.t, b: b.t });
        }
      }
    }
    return { trade, room, pairs };
  }

  // ---------------------------------------------------------------- Filter / Gruppierung
  function visibleTasks(conf) {
    const q = ui.search.trim().toLowerCase();
    return state.tasks.filter((t) => {
      if (ui.hiddenTrades.includes(t.trade)) return false;
      if (ui.room && t.room !== ui.room) return false;
      if (q && !`${t.title} ${t.room} ${t.trade} ${t.note}`.toLowerCase().includes(q)) return false;
      switch (ui.status) {
        case 'planned': return !!t.start;
        case 'unplanned': return !t.start;
        case 'open': return !t.done;
        case 'conflict': return conf.trade.has(t.id) || (ui.showRoomOverlap && conf.room.has(t.id));
        default: return true;
      }
    });
  }
  function grouped(tasks) {
    const keyOf = (t) => (ui.groupBy === 'trade' ? t.trade : t.room);
    const order = ui.groupBy === 'trade' ? state.trades.map((x) => x.name) : state.rooms;
    const idx = new Map(state.tasks.map((t, i) => [t.id, i]));
    const map = new Map(order.map((k) => [k, []]));
    for (const t of tasks) { const k = keyOf(t); if (!map.has(k)) map.set(k, []); map.get(k).push(t); }
    const res = [];
    for (const [key, list] of map) {
      if (!list.length) continue;
      list.sort((a, b) => {
        const sa = span(a), sb = span(b);
        if (sa && sb && sa.s !== sb.s) return sa.s - sb.s;
        if (!!sa !== !!sb) return sa ? -1 : 1;
        return idx.get(a.id) - idx.get(b.id);
      });
      res.push({ key, tasks: list });
    }
    return res;
  }

  // ---------------------------------------------------------------- Render
  let conflicts = computeConflicts();
  let range = { r0: 0, r1: 0 };

  function render() {
    conflicts = computeConflicts();
    renderToolbarState();
    renderLegend();
    renderStats();
    const vis = visibleTasks(conflicts);
    $('#view-gantt').hidden = ui.view !== 'gantt';
    $('#view-table').hidden = ui.view !== 'table';
    $('#view-trades').hidden = ui.view !== 'trades';
    if (ui.view === 'gantt') renderGantt(vis);
    else if (ui.view === 'table') renderTable(vis);
    else renderTrades(vis);
  }

  function renderToolbarState() {
    document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === ui.view));
    document.querySelectorAll('[data-group]').forEach((b) => b.classList.toggle('active', b.dataset.group === ui.groupBy));
    $('#group-switch').hidden = ui.view !== 'gantt';
    $('#zoom-wrap').hidden = ui.view !== 'gantt';
    $('#zoom').value = ui.dw;
    $('#project-start').value = state.projectStart;
    $('#status-filter').value = ui.status;
    if (document.activeElement !== $('#search')) $('#search').value = ui.search;
    const rs = $('#room-filter');
    rs.innerHTML = '<option value="">Alle Räume</option>' + state.rooms.map((r) => `<option ${r === ui.room ? 'selected' : ''}>${esc(r)}</option>`).join('');
    $('#btn-undo').disabled = !undoStack.length;
    $('#btn-redo').disabled = !redoStack.length;
    $('#room-list').innerHTML = state.rooms.map((r) => `<option value="${esc(r)}">`).join('');
    $('#trade-list').innerHTML = state.trades.map((t) => `<option value="${esc(t.name)}">`).join('');
  }

  function renderLegend() {
    const counts = new Map();
    for (const t of state.tasks) counts.set(t.trade, (counts.get(t.trade) || 0) + 1);
    $('#legend').innerHTML = state.trades.filter((t) => counts.get(t.name)).map((t) => {
      const off = ui.hiddenTrades.includes(t.name);
      return `<button class="chip ${off ? 'off' : ''}" data-trade="${esc(t.name)}" title="Klick: ein-/ausblenden · Alt+Klick: nur diesen zeigen">
        <span class="dot" style="background:${t.color}"></span>${esc(t.name)} <span class="cnt">${counts.get(t.name)}</span></button>`;
    }).join('') + (ui.hiddenTrades.length ? '<button class="chip reset" data-trade-reset>Alle zeigen</button>' : '');
  }

  function renderStats() {
    const total = state.tasks.length;
    const planned = state.tasks.filter((t) => t.start);
    const done = state.tasks.filter((t) => t.done).length;
    let first = null, last = null;
    for (const t of planned) { const sp = span(t); first = first == null ? sp.s : Math.min(first, sp.s); last = last == null ? sp.e : Math.max(last, sp.e); }
    const nTrade = conflicts.pairs.filter((p) => p.kind === 'trade').length;
    const nRoom = conflicts.pairs.filter((p) => p.kind === 'room').length;
    $('#stats').innerHTML = `
      <span><b>${total}</b> Tätigkeiten</span>
      <span><b>${planned.length}</b> geplant</span>
      <span class="${total - planned.length ? 'warn-text' : ''}"><b>${total - planned.length}</b> ungeplant</span>
      <span><b>${done}</b> erledigt</span>
      ${first != null ? `<span>Bauzeit <b>${dmy(first)} – ${dmy(last)}</b> (${workdaysBetween(first, last)} AT, KW ${isoWeek(first)}–${isoWeek(last)})</span>` : ''}
      <button class="link ${nTrade ? 'bad' : ''}" id="btn-conflicts">${nTrade ? '⚠ ' : ''}${nTrade} Doppelbelegung${nTrade === 1 ? '' : 'en'} · ${nRoom} Raumüberschneidung${nRoom === 1 ? '' : 'en'}</button>`;
  }

  // ---------------------------------------------------------------- Gantt
  function computeRange() {
    let min = toDay(state.projectStart), max = min + 60;
    for (const t of state.tasks) { const sp = span(t); if (sp) { min = Math.min(min, sp.s); max = Math.max(max, sp.e); } }
    const r0 = mondayOf(min - 7);
    const r1 = mondayOf(max + 28) + 6;
    return { r0, r1 };
  }

  function renderGantt(vis) {
    const scroller = $('#gantt');
    const keep = { left: scroller.scrollLeft, top: scroller.scrollTop, had: scroller.dataset.ready };
    const dw = ui.dw;
    range = computeRange();
    const { r0, r1 } = range;
    const days = r1 - r0 + 1, W = days * dw;

    // Kopf: Monate + Tage/Wochen
    let months = '', lower = '';
    for (let d = r0; d <= r1;) {
      const dt = new Date(d * DAY);
      const mEnd = Math.min(r1, Math.round(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1) / DAY) - 1);
      months += `<div class="m" style="left:${(d - r0) * dw}px;width:${(mEnd - d + 1) * dw}px"><span>${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}</span></div>`;
      d = mEnd + 1;
    }
    const today = todayDay();
    if (dw >= 20) {
      for (let d = r0; d <= r1; d++) {
        const dt = new Date(d * DAY);
        const hn = holidayName(d);
        lower += `<div class="d ${isWeekend(d) ? 'we' : ''} ${hn ? 'hol' : ''} ${d === today ? 'today' : ''} ${dow(d) === 1 ? 'mon' : ''}" style="left:${(d - r0) * dw}px;width:${dw}px" title="${fmt(d)} · KW ${isoWeek(d)}${hn ? ' · Feiertag: ' + hn : ''}">
          <small>${WD[dow(d)].slice(0, dw >= 26 ? 2 : 1)}</small>${dt.getUTCDate()}</div>`;
      }
    } else {
      for (let d = r0; d <= r1; d += 7) lower += `<div class="d mon" style="left:${(d - r0) * dw}px;width:${7 * dw}px" title="ab ${fmt(d)}">KW ${isoWeek(d)}</div>`;
    }

    // Zeilen
    const groups = grouped(vis);
    const ps = toDay(state.projectStart);
    let rows = '';
    for (const g of groups) {
      const collapsed = ui.collapsed.includes(ui.groupBy + ':' + g.key);
      let gmin = null, gmax = null, nPlanned = 0;
      for (const t of g.tasks) { const sp = span(t); if (sp) { nPlanned++; gmin = gmin == null ? sp.s : Math.min(gmin, sp.s); gmax = gmax == null ? sp.e : Math.max(gmax, sp.e); } }
      const gColor = ui.groupBy === 'trade' ? tradeColor(g.key) : null;
      rows += `<div class="g-row group" data-group-key="${esc(g.key)}">
        <div class="g-label" data-toggle="${esc(g.key)}">
          <span class="caret">${collapsed ? '▸' : '▾'}</span>
          ${gColor ? `<span class="dot" style="background:${gColor}"></span>` : ''}
          <span class="lbl-title">${esc(g.key)}</span>
          <span class="lbl-count">${nPlanned}/${g.tasks.length}</span>
          <button class="add" data-add-group="${esc(g.key)}" title="Tätigkeit hinzufügen">+</button>
        </div>
        <div class="g-track" style="width:${W}px">${gmin != null ? `<div class="sum" style="left:${(gmin - r0) * dw}px;width:${(gmax - gmin + 1) * dw}px" title="${fmt(gmin)} – ${fmt(gmax)}"></div>` : ''}</div>
      </div>`;
      if (collapsed) continue;
      for (const t of g.tasks) {
        const sp = span(t);
        const color = tradeColor(t.trade);
        const cT = conflicts.trade.has(t.id), cR = ui.showRoomOverlap && conflicts.room.has(t.id);
        const sub = ui.groupBy === 'trade' ? t.room : t.trade;
        let bar;
        if (sp) {
          const w = (sp.e - sp.s + 1) * dw;
          const tip = `${t.title}\n${t.room} · ${t.trade}\n${fmt(sp.s)} – ${fmt(sp.e)} (${t.duration} AT)${t.note ? '\n' + t.note : ''}${cT ? '\n⚠ Handwerker gleichzeitig anderswo eingeplant' : ''}${cR ? '\n⚠ Raum gleichzeitig von anderem Handwerker belegt' : ''}`;
          bar = `<div class="bar ${t.done ? 'done' : ''} ${cT ? 'c-trade' : cR ? 'c-room' : ''}" data-id="${t.id}"
            style="left:${(sp.s - r0) * dw + 1}px;width:${w - 2}px;--c:${color}" title="${esc(tip)}">
            <span class="bar-txt">${w >= 140 ? (t.done ? '✓ ' : '') + esc(t.title) : t.done ? '✓' : ''}</span><span class="handle" title="Dauer ziehen"></span></div>`;
          if (w < 140) bar += `<span class="bar-after" style="left:${(sp.e - r0 + 1) * dw + 4}px">${esc(t.title)}</span>`;
        } else {
          bar = `<span class="unplanned" style="left:${(Math.max(ps, r0) - r0) * dw + 4}px">ungeplant · Doppelklick zum Einplanen</span>`;
        }
        rows += `<div class="g-row task ${sp ? '' : 'is-unplanned'}" data-id="${t.id}">
          <div class="g-label" data-edit="${t.id}" title="${esc(t.title + ' · ' + t.room + ' · ' + t.trade)}">
            <span class="dot" style="background:${color}"></span>
            <span class="lbl-title ${t.done ? 'strike' : ''}">${esc(t.title)}</span>
            <span class="lbl-sub">${esc(sub)}</span>
            ${cT ? '<span class="warn" title="Doppelbelegung Handwerker">⚠</span>' : cR ? '<span class="warn soft" title="Raumüberschneidung">◐</span>' : ''}
          </div>
          <div class="g-track" data-track="${t.id}" style="width:${W}px">${bar}</div>
        </div>`;
      }
    }
    if (!state.tasks.length) rows = `<div class="empty">Noch keine Tätigkeiten vorhanden.<br><br>
      <button class="primary" data-import-xlsx>Excel importieren (.xlsx)…</button><br><br>
      <span class="small">Erwartet ein Blatt mit den Spalten Raum / Handwerker / Arbeiten.</span></div>`;
    else if (!groups.length) rows = '<div class="empty">Keine Tätigkeiten für diesen Filter.</div>';

    let holidayCols = '';
    for (let d = r0; d <= r1; d++) {
      const hn = holidayName(d);
      if (hn && !isWeekend(d)) holidayCols += `<div class="hol-col" style="left:${LABEL_W + (d - r0) * dw}px;width:${dw}px" title="Feiertag: ${esc(hn)} – kein Arbeitstag"></div>`;
    }
    const todayLine = today >= r0 && today <= r1 ? `<div class="today-line" style="left:${LABEL_W + (today - r0) * dw + dw / 2}px" title="Heute"></div>` : '';
    const startLine = ps >= r0 && ps <= r1 ? `<div class="start-line" style="left:${LABEL_W + (ps - r0) * dw}px" title="Projektstart ${fmt(ps)}"></div>` : '';

    scroller.innerHTML = `<div class="g-inner" style="width:${LABEL_W + W}px;--dw:${dw}px">
      <div class="g-head">
        <div class="g-corner"><span>${ui.groupBy === 'room' ? 'Raum / Tätigkeit' : 'Handwerker / Tätigkeit'}</span>
          <span class="corner-actions"><button class="link" id="btn-expand">alle auf</button> · <button class="link" id="btn-collapse">alle zu</button></span></div>
        <div class="g-scale" style="width:${W}px"><div class="g-months">${months}</div><div class="g-days">${lower}</div></div>
      </div>
      <div class="g-body">${holidayCols}${rows}${todayLine}${startLine}</div>
    </div>`;

    if (keep.had) { scroller.scrollLeft = keep.left; scroller.scrollTop = keep.top; }
    else { scroller.scrollLeft = Math.max(0, (Math.min(ps, today) - r0 - 3) * dw); scroller.dataset.ready = '1'; }
  }

  // Drag & Drop der Balken
  let drag = null;
  function dayAtClientX(track, clientX) { return range.r0 + Math.floor((clientX - track.getBoundingClientRect().left) / ui.dw); }
  function setupGanttEvents() {
    const sc = $('#gantt');
    const tip = $('#dragtip');
    sc.addEventListener('pointerdown', (e) => {
      const bar = e.target.closest('.bar');
      if (!bar || e.button !== 0) return;
      const t = taskById(bar.dataset.id);
      const sp = span(t);
      drag = { id: t.id, bar, resize: e.target.classList.contains('handle'), x0: e.clientX, s: sp.s, e: sp.e, dur: t.duration, ns: sp.s, nd: t.duration, moved: false };
      bar.setPointerCapture(e.pointerId);
      bar.classList.add('dragging');
      e.preventDefault();
    });
    sc.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dd = Math.round((e.clientX - drag.x0) / ui.dw);
      if (Math.abs(e.clientX - drag.x0) > 3) drag.moved = true;
      if (!drag.moved) return;
      if (drag.resize) {
        const newEnd = Math.max(drag.s, drag.e + dd);
        drag.nd = Math.max(1, workdaysBetween(drag.s, newEnd));
        drag.ns = drag.s;
      } else {
        drag.ns = nextWork(drag.s + dd);
        drag.nd = drag.dur;
      }
      const ne = endOf(drag.ns, drag.nd);
      drag.bar.style.left = (drag.ns - range.r0) * ui.dw + 1 + 'px';
      drag.bar.style.width = (ne - drag.ns + 1) * ui.dw - 2 + 'px';
      tip.textContent = `${fmt(drag.ns)} – ${fmt(ne)} · ${drag.nd} AT`;
      tip.style.left = e.clientX + 14 + 'px';
      tip.style.top = e.clientY + 14 + 'px';
      tip.hidden = false;
    });
    const end = () => {
      if (!drag) return;
      const d = drag; drag = null;
      tip.hidden = true;
      d.bar.classList.remove('dragging');
      if (!d.moved) return openEdit(d.id);
      if (d.ns === d.s && d.nd === d.dur) return render();
      commit(() => { const t = taskById(d.id); t.start = fromDay(d.ns); t.duration = d.nd; });
    };
    sc.addEventListener('pointerup', end);
    sc.addEventListener('pointercancel', end);

    sc.addEventListener('dblclick', (e) => {
      const track = e.target.closest('[data-track]');
      if (!track || e.target.closest('.bar')) return;
      const day = nextWork(dayAtClientX(track, e.clientX));
      commit(() => { taskById(track.dataset.track).start = fromDay(day); }, `Eingeplant ab ${fmt(day)}`);
    });

    sc.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add-group]');
      if (add) { e.stopPropagation(); const k = add.dataset.addGroup; return openEdit(null, ui.groupBy === 'trade' ? { trade: k } : { room: k }); }
      if (e.target.id === 'btn-expand') { ui.collapsed = []; saveUI(); return render(); }
      if (e.target.id === 'btn-collapse') { ui.collapsed = grouped(state.tasks).map((g) => ui.groupBy + ':' + g.key); saveUI(); return render(); }
      const tg = e.target.closest('[data-toggle]');
      if (tg) {
        const k = ui.groupBy + ':' + tg.dataset.toggle;
        ui.collapsed = ui.collapsed.includes(k) ? ui.collapsed.filter((x) => x !== k) : [...ui.collapsed, k];
        saveUI(); return render();
      }
      const ed = e.target.closest('[data-edit]');
      if (ed) openEdit(ed.dataset.edit);
    });
  }

  // ---------------------------------------------------------------- Tabelle
  function renderTable(vis) {
    const { key, dir } = ui.sort;
    const val = (t) => {
      switch (key) {
        case 'start': { const sp = span(t); return sp ? sp.s : Infinity; }
        case 'end': { const sp = span(t); return sp ? sp.e : Infinity; }
        case 'duration': return t.duration;
        case 'done': return t.done ? 1 : 0;
        default: return String(t[key] || '');
      }
    };
    const list = [...vis].sort((a, b) => {
      const va = val(a), vb = val(b);
      const c = typeof va === 'number' && typeof vb === 'number' ? (va === vb ? 0 : va < vb ? -1 : 1) : collator.compare(String(va), String(vb));
      return c * dir || collator.compare(a.room, b.room);
    });
    const th = (k, label) => `<th data-sort="${k}" class="${key === k ? 'sorted' : ''}">${label}${key === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    const roomOpts = (sel) => state.rooms.map((r) => `<option ${r === sel ? 'selected' : ''}>${esc(r)}</option>`).join('');
    const tradeOpts = (sel) => state.trades.map((r) => `<option ${r.name === sel ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
    $('#view-table').innerHTML = `<table class="grid">
      <thead><tr>${th('room', 'Raum')}${th('trade', 'Handwerker')}${th('title', 'Tätigkeit')}${th('start', 'Start')}${th('duration', 'Dauer (AT)')}${th('end', 'Ende')}<th>KW</th>${th('note', 'Notiz')}${th('done', '✓')}<th></th></tr></thead>
      <tbody>${list.map((t) => {
        const sp = span(t);
        const cT = conflicts.trade.has(t.id), cR = ui.showRoomOverlap && conflicts.room.has(t.id);
        return `<tr data-id="${t.id}" class="${t.done ? 'done' : ''}">
          <td><select data-f="room">${roomOpts(t.room)}</select></td>
          <td><span class="dot" style="background:${tradeColor(t.trade)}"></span><select data-f="trade">${tradeOpts(t.trade)}</select></td>
          <td><input data-f="title" value="${esc(t.title)}"></td>
          <td><input type="date" data-f="start" value="${t.start || ''}"></td>
          <td><input type="number" min="1" data-f="duration" value="${t.duration}" class="num"></td>
          <td class="nowrap">${sp ? fmt(sp.e) : '<span class="muted">–</span>'} ${cT ? '<span class="warn" title="Doppelbelegung Handwerker">⚠</span>' : cR ? '<span class="warn soft" title="Raumüberschneidung">◐</span>' : ''}</td>
          <td class="nowrap">${sp ? (isoWeek(sp.s) === isoWeek(sp.e) ? isoWeek(sp.s) : isoWeek(sp.s) + '–' + isoWeek(sp.e)) : ''}</td>
          <td><input data-f="note" value="${esc(t.note)}" placeholder="…"></td>
          <td><input type="checkbox" data-f="done" ${t.done ? 'checked' : ''}></td>
          <td class="nowrap"><button class="icon" data-edit="${t.id}" title="Bearbeiten">✎</button><button class="icon" data-del="${t.id}" title="Löschen">🗑</button></td>
        </tr>`;
      }).join('') || '<tr><td colspan="10" class="empty">Keine Tätigkeiten für diesen Filter.</td></tr>'}</tbody></table>`;
  }
  function setupTableEvents() {
    const v = $('#view-table');
    v.addEventListener('change', (e) => {
      const f = e.target.dataset.f;
      const tr = e.target.closest('tr[data-id]');
      if (!f || !tr) return;
      const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      commit(() => {
        const t = taskById(tr.dataset.id);
        if (f === 'duration') t.duration = Math.max(1, parseInt(value, 10) || 1);
        else if (f === 'start') t.start = value || null;
        else t[f] = value;
      });
    });
    v.addEventListener('click', (e) => {
      const s = e.target.closest('[data-sort]');
      if (s) { ui.sort = { key: s.dataset.sort, dir: ui.sort.key === s.dataset.sort ? -ui.sort.dir : 1 }; saveUI(); return render(); }
      const ed = e.target.closest('[data-edit]');
      if (ed) return openEdit(ed.dataset.edit);
      const del = e.target.closest('[data-del]');
      if (del) deleteTask(del.dataset.del);
    });
  }

  // ---------------------------------------------------------------- Handwerker-Übersicht
  function renderTrades(vis) {
    const byTrade = new Map();
    for (const t of vis) { if (!byTrade.has(t.trade)) byTrade.set(t.trade, []); byTrade.get(t.trade).push(t); }
    const cards = state.trades.filter((tr) => byTrade.has(tr.name)).map((tr) => {
      const list = byTrade.get(tr.name).sort((a, b) => { const sa = span(a), sb = span(b); return (sa ? sa.s : Infinity) - (sb ? sb.s : Infinity) || collator.compare(a.room, b.room); });
      const planned = list.filter((t) => t.start);
      const days = new Set();
      for (const t of planned) { const sp = span(t); for (let d = sp.s; d <= sp.e; d++) if (isWork(d)) days.add(d); }
      const sorted = [...days].sort((a, b) => a - b);
      return `<section class="card" style="--c:${tr.color}">
        <header><input type="color" value="${tr.color}" data-color="${esc(tr.name)}" title="Farbe ändern"><h3>${esc(tr.name)}</h3>
          <label class="crews" title="Anzahl Equipen: in so vielen Räumen kann der Handwerker gleichzeitig arbeiten">Equipen <input type="number" min="1" max="9" value="${crewsOf(tr.name)}" data-crews="${esc(tr.name)}"></label>
          <span class="muted">${sorted.length ? `${dmy(sorted[0])} – ${dmy(sorted[sorted.length - 1])} · ${sorted.length} Einsatztage` : 'noch nicht eingeplant'}</span></header>
        <table class="mini"><tbody>${list.map((t) => {
          const sp = span(t);
          const cT = conflicts.trade.has(t.id);
          return `<tr data-edit="${t.id}" class="${t.done ? 'done' : ''} ${sp ? '' : 'unpl'}">
            <td class="nowrap">${sp ? (sp.s === sp.e ? fmt(sp.s) : `${fmt(sp.s)} – ${fmt(sp.e)}`) : '<span class="warn-text">ungeplant</span>'}</td>
            <td class="nowrap muted">${sp ? 'KW ' + isoWeek(sp.s) : ''}</td>
            <td>${esc(t.room)}</td><td>${t.done ? '✓ ' : ''}${esc(t.title)}${t.note ? `<div class="muted small">${esc(t.note)}</div>` : ''}</td>
            <td class="nowrap">${t.duration} AT ${cT ? '<span class="warn" title="Doppelbelegung">⚠</span>' : ''}</td></tr>`;
        }).join('')}</tbody></table></section>`;
    });
    $('#view-trades').innerHTML = cards.join('') || '<div class="empty">Keine Tätigkeiten für diesen Filter.</div>';
  }
  function setupTradesEvents() {
    const v = $('#view-trades');
    v.addEventListener('click', (e) => { const r = e.target.closest('[data-edit]'); if (r) openEdit(r.dataset.edit); });
    v.addEventListener('change', (e) => {
      const name = e.target.dataset.color;
      if (name) commit(() => { state.trades.find((x) => x.name === name).color = e.target.value; });
      const cn = e.target.dataset.crews;
      if (cn) commit(() => { state.trades.find((x) => x.name === cn).crews = Math.max(1, parseInt(e.target.value, 10) || 1); });
    });
  }

  // ---------------------------------------------------------------- Dialog Tätigkeit
  let editingId = null;
  function openEdit(id, preset = {}) {
    editingId = id;
    const t = id ? taskById(id) : { title: '', room: preset.room || ui.room || '', trade: preset.trade || '', start: null, duration: 1, note: '', done: false };
    const f = $('#task-form').elements;
    f.title.value = t.title;
    f.room.value = t.room;
    f.trade.value = t.trade;
    f.start.value = t.start || '';
    f.duration.value = t.duration;
    f.note.value = t.note || '';
    f.done.checked = !!t.done;
    $('#dlg-task-title').textContent = id ? 'Tätigkeit bearbeiten' : 'Neue Tätigkeit';
    $('#btn-delete').hidden = !id;
    $('#btn-duplicate').hidden = !id;
    updateEditInfo();
    $('#dlg-task').showModal();
    f.title.focus();
  }
  function updateEditInfo() {
    const f = $('#task-form').elements;
    const info = $('#task-info');
    if (!f.start.value) { info.textContent = 'Ohne Startdatum bleibt die Tätigkeit ungeplant.'; return; }
    const s = nextWork(toDay(f.start.value));
    const e = endOf(s, Math.max(1, parseInt(f.duration.value, 10) || 1));
    let msg = `${fmt(s)} – ${fmt(e)} · KW ${isoWeek(s)}${isoWeek(e) !== isoWeek(s) ? '–' + isoWeek(e) : ''}`;
    const s0 = toDay(f.start.value);
    if (s !== s0) msg += ` (${holidayName(s0) ? holidayName(s0) + ' ist Feiertag' : 'Wochenende'} – Start auf nächsten Arbeitstag verschoben)`;
    const hols = [];
    for (let d = s; d <= e; d++) if (holidayName(d) && !isWeekend(d)) hols.push(`${holidayName(d)} ${dmy(d)}`);
    if (hols.length) msg += `\nFeiertag übersprungen (kein Arbeitstag): ${hols.join(', ')}`;
    const others = state.tasks.filter((o) => o.id !== editingId && o.trade === f.trade.value && o.room !== f.room.value && span(o) && span(o).s <= e && span(o).e >= s);
    if (new Set(others.map((o) => o.room)).size >= crewsOf(f.trade.value)) msg += `\n⚠ ${f.trade.value} ist in dieser Zeit bereits eingeplant: ` + others.map((o) => `${o.title} (${o.room})`).join(', ');
    info.textContent = msg;
  }
  function readForm() {
    const f = $('#task-form').elements;
    return {
      title: f.title.value.trim(), room: f.room.value.trim(), trade: f.trade.value.trim(),
      start: f.start.value || null, duration: Math.max(1, parseInt(f.duration.value, 10) || 1),
      note: f.note.value.trim(), done: f.done.checked,
    };
  }
  function deleteTask(id) {
    const t = taskById(id);
    if (!t || !confirm(`«${t.title}» (${t.room}) löschen?`)) return false;
    commit(() => { state.tasks = state.tasks.filter((x) => x.id !== id); }, 'Gelöscht – Rückgängig mit ⌘Z');
    return true;
  }
  function setupDialog() {
    const dlg = $('#dlg-task');
    const f = $('#task-form');
    f.addEventListener('input', updateEditInfo);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = readForm();
      if (!data.title || !data.room || !data.trade) return toast('Tätigkeit, Raum und Handwerker sind Pflicht');
      commit(() => {
        if (editingId) Object.assign(taskById(editingId), data);
        else state.tasks.push({ id: 't' + state.seq++, ...data });
      }, editingId ? 'Gespeichert' : 'Tätigkeit hinzugefügt');
      dlg.close();
    });
    $('#btn-cancel').addEventListener('click', () => dlg.close());
    $('#btn-delete').addEventListener('click', () => { if (deleteTask(editingId)) dlg.close(); });
    $('#btn-duplicate').addEventListener('click', () => {
      const data = readForm();
      commit(() => { state.tasks.push({ id: 't' + state.seq++, ...data, title: data.title + ' (Kopie)' }); }, 'Dupliziert');
      dlg.close();
    });
    $('#btn-unplan').addEventListener('click', () => { f.elements.start.value = ''; updateEditInfo(); });
  }

  // ---------------------------------------------------------------- Konfliktliste
  function openConflicts() {
    const rows = conflicts.pairs.filter((p) => p.kind === 'trade' || ui.showRoomOverlap).map((p) => {
      const a = span(p.a), b = span(p.b);
      const from = Math.max(a.s, b.s), to = Math.min(a.e, b.e);
      return `<li class="${p.kind}">
        <b>${p.kind === 'trade' ? '⚠ ' + esc(p.a.trade) : '◐ ' + esc(p.a.room)}</b> · ${from === to ? fmt(from) : fmt(from) + ' – ' + fmt(to)}<br>
        <button class="link" data-edit="${p.a.id}">${esc(p.a.title)} (${esc(p.kind === 'trade' ? p.a.room : p.a.trade)})</button> ↔
        <button class="link" data-edit="${p.b.id}">${esc(p.b.title)} (${esc(p.kind === 'trade' ? p.b.room : p.b.trade)})</button></li>`;
    });
    $('#conflict-list').innerHTML = rows.length ? rows.join('') : '<li>Keine Überschneidungen 👍</li>';
    $('#show-room-overlap').checked = ui.showRoomOverlap;
    $('#dlg-conflicts').showModal();
  }

  // ---------------------------------------------------------------- Import / Export
  function exportCSV() {
    const head = ['Raum', 'Handwerker', 'Tätigkeit', 'Start', 'Ende', 'Dauer (AT)', 'KW', 'Notiz', 'Erledigt'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const list = [...state.tasks].sort((a, b) => (span(a)?.s ?? Infinity) - (span(b)?.s ?? Infinity));
    const lines = [head.map(q).join(';')].concat(list.map((t) => {
      const sp = span(t);
      return [t.room, t.trade, t.title, sp ? dmy(sp.s) : '', sp ? dmy(sp.e) : '', t.duration, sp ? isoWeek(sp.s) : '', t.note, t.done ? 'ja' : ''].map(q).join(';');
    }));
    download(`Bauprogramm_${fromDay(todayDay())}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  }
  function exportJSON() {
    download(`Bauprogramm_${fromDay(todayDay())}.json`, JSON.stringify(state, null, 1), 'application/json');
  }
  async function importJSON(file) {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.tasks)) throw new Error('Keine gültige Bauprogramm-Datei');
    commit(() => { state = data; }, `${data.tasks.length} Tätigkeiten geladen`);
  }
  async function importExcel(file) {
    const sheets = await window.XlsxLite.read(file);
    const head = (row) => Object.fromEntries((row || []).map((v, i) => [String(v).trim().toLowerCase(), i]));
    const rooms = [], trades = [], items = [];
    const add = (l, v) => { if (v && !l.includes(v)) l.push(v); };
    for (const rows of Object.values(sheets)) {
      const h = head(rows[0]);
      if ('raum' in h && 'handwerker' in h && !('arbeiten' in h)) for (const r of rows.slice(1)) { add(rooms, (r[h.raum] || '').trim()); add(trades, (r[h.handwerker] || '').trim()); }
    }
    for (const rows of Object.values(sheets)) {
      const h = head(rows[0]);
      if (!('raum' in h && 'handwerker' in h && 'arbeiten' in h)) continue;
      for (const r of rows.slice(1)) {
        const room = (r[h.raum] || '').trim(), trade = (r[h.handwerker] || '').trim();
        if (!room && !trade) continue;
        add(rooms, room); add(trades, trade);
        for (const line of String(r[h.arbeiten] || '').split(/\r?\n/)) if (line.trim()) items.push({ room, trade, title: line.trim() });
      }
    }
    if (!items.length) throw new Error('Kein Blatt mit den Spalten Raum / Handwerker / Arbeiten gefunden');
    const key = (t) => `${t.room}|${t.trade}|${t.title}`.toLowerCase();
    const existing = new Map(state.tasks.map((t) => [key(t), t]));
    const incoming = new Set(items.map(key));
    const kept = items.filter((i) => existing.has(key(i))).length;
    const fresh = items.length - kept;
    const removed = state.tasks.filter((t) => !incoming.has(key(t)));
    const msg = `Excel-Import «${file.name}»:\n• ${kept} Tätigkeiten bleiben (Planung bleibt erhalten)\n• ${fresh} neue Tätigkeiten (ungeplant)\n• ${removed.length} Tätigkeiten sind nicht mehr in der Excel` +
      (removed.length ? '\n\nOK = übernehmen und diese entfernen\nAbbrechen = nichts ändern' : '\n\nÜbernehmen?');
    if (!confirm(msg)) return;
    commit(() => {
      const next = [];
      const seen = new Set();
      for (const i of items) {
        const k = key(i);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(existing.get(k) || { id: 't' + state.seq++, ...i, duration: 1, start: null, note: '', done: false });
      }
      state.tasks = next;
      state.rooms = rooms;
      const old = new Map(state.trades.map((t) => [t.name, t.color]));
      state.trades = trades.map((name, idx) => ({ name, color: old.get(name) || PALETTE[idx % PALETTE.length] }));
    }, 'Excel importiert');
  }
  function pickFile(accept, handler) {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.onchange = async () => {
      if (!inp.files[0]) return;
      try { await handler(inp.files[0]); } catch (err) { alert('Import fehlgeschlagen: ' + err.message); }
    };
    inp.click();
  }

  // ---------------------------------------------------------------- Datendatei
  function renderFileStatus(st) {
    const b = $('#file-status');
    const time = st.savedAt ? st.savedAt.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }) : '';
    const map = {
      unsupported: ['⚠ Nur Browser-Speicher', 'warn', 'Dieser Browser kann nicht direkt in eine Datei speichern (nur Chrome/Edge). Gespeichert wird im Browser – sichere regelmässig über ☰ → Planung sichern.'],
      none: ['💾 Datendatei wählen…', 'warn', 'Noch keine Datendatei verbunden – Planung liegt nur im Browser.'],
      permission: [`🔒 ${st.name} freigeben`, 'warn', 'Klicken, um den Zugriff auf die Datendatei zu erlauben. Bis dahin wird nicht in die Datei gespeichert.'],
      dirty: [`● ${st.name}`, '', 'Änderungen werden gespeichert…'],
      saved: [`✓ ${st.name}${time ? ' · ' + time : ''}`, 'ok', `Automatisch gespeichert in ${st.name}${time ? ' um ' + time : ''}. Klick für Optionen.`],
      error: ['⚠ Speicherfehler', 'bad', 'Fehler beim Speichern: ' + st.error + '\nKlicken für Optionen.'],
    };
    const [label, cls, title] = map[st.state] || map.none;
    b.textContent = label;
    b.className = 'file-status ' + cls;
    b.title = title;
    $('#banner-permission').hidden = st.state !== 'permission';
    $('#banner-permission-name').textContent = st.name;
  }
  async function reconnectFile() {
    try {
      const data = await FS.reconnect();
      if (data) loadState(data, `Geladen aus ${FS.status.name}`);
      else { FS.save(state); toast('Datendatei verbunden'); }
    } catch (err) { toast('Kein Zugriff: ' + err.message); }
  }
  function openFileDialog() {
    if (!FS.supported) return alert(unsupportedMsg());
    const st = FS.status;
    $('#file-current').textContent = st.name ? `Aktuell verbunden: ${st.name}` : 'Noch keine Datei verbunden – die Planung liegt nur im Browser.';
    $('#btn-file-disconnect').hidden = !st.name;
    $('#btn-file-retry').hidden = st.state !== 'error';
    $('#dlg-file').showModal();
  }
  function unsupportedMsg() {
    return 'Direktes Speichern in eine Datei funktioniert nur in Chrome oder Edge.\nIn diesem Browser wird nur im Browser-Speicher gesichert – nutze ☰ → «Planung sichern (.json)».';
  }
  function setupFile() {
    FS.onStatus(renderFileStatus);
    FS.onExternal((data) => { if (data) loadState(data, 'Datei neu geladen'); });
    $('#file-status').addEventListener('click', () => (FS.status.state === 'permission' ? reconnectFile() : openFileDialog()));
    $('#btn-reconnect').addEventListener('click', reconnectFile);
    $('#btn-file-new').addEventListener('click', async () => {
      try { await FS.create(state); $('#dlg-file').close(); toast(`Gespeichert in ${FS.status.name}`); }
      catch (err) { if (err.name !== 'AbortError') alert('Datei konnte nicht angelegt werden: ' + err.message); }
    });
    $('#btn-file-open').addEventListener('click', async () => {
      try {
        const data = await FS.open();
        $('#dlg-file').close();
        if (!data) { FS.save(state); return toast(`Leere Datei – aktueller Stand gespeichert in ${FS.status.name}`); }
        loadState(data, `${data.tasks.length} Tätigkeiten aus ${FS.status.name} geladen`);
      } catch (err) { if (err.name !== 'AbortError') alert('Datei konnte nicht geöffnet werden: ' + err.message); }
    });
    $('#btn-file-disconnect').addEventListener('click', async () => {
      if (!confirm('Verbindung zur Datendatei trennen? Die Datei bleibt erhalten, gespeichert wird danach nur noch im Browser.')) return;
      await FS.disconnect(); $('#dlg-file').close(); toast('Verbindung getrennt');
    });
    $('#btn-file-retry').addEventListener('click', () => { FS.save(state); FS.flush(); $('#dlg-file').close(); });
    // Datei wurde in einem anderen Fenster geändert -> beim Zurückkehren neu laden
    window.addEventListener('focus', async () => {
      const data = await FS.checkExternal();
      if (data) loadState(data, 'Datei wurde extern geändert – neu geladen');
    });
    window.addEventListener('beforeunload', (e) => { if (FS.dirty) { FS.flush(); e.preventDefault(); e.returnValue = ''; } });
    FS.init().then((r) => {
      if ('data' in r) {
        if (r.data) loadState(r.data);
        else FS.save(state);
      }
    });
  }

  // ---------------------------------------------------------------- Toolbar / Tastatur
  function setupToolbar() {
    document.addEventListener('click', (e) => {
      const v = e.target.closest('[data-view]');
      if (v) { ui.view = v.dataset.view; saveUI(); return render(); }
      const g = e.target.closest('[data-group]');
      if (g) { ui.groupBy = g.dataset.group; saveUI(); return render(); }
      const chip = e.target.closest('[data-trade]');
      if (chip) {
        const n = chip.dataset.trade;
        if (e.altKey) ui.hiddenTrades = state.trades.map((t) => t.name).filter((x) => x !== n);
        else ui.hiddenTrades = ui.hiddenTrades.includes(n) ? ui.hiddenTrades.filter((x) => x !== n) : [...ui.hiddenTrades, n];
        saveUI(); return render();
      }
      if (e.target.closest('[data-trade-reset]')) { ui.hiddenTrades = []; saveUI(); return render(); }
      if (e.target.closest('[data-import-xlsx]')) return pickFile('.xlsx', importExcel);
      if (e.target.id === 'btn-conflicts') return openConflicts();
      const inConf = e.target.closest('#dlg-conflicts [data-edit]');
      if (inConf) { $('#dlg-conflicts').close(); return openEdit(inConf.dataset.edit); }
      const m = e.target.closest('#menu');
      if (!m && !e.target.closest('#btn-menu')) $('#menu').hidden = true;
    });
    $('#btn-menu').addEventListener('click', () => { $('#menu').hidden = !$('#menu').hidden; });
    $('#menu').addEventListener('click', (e) => {
      const a = e.target.closest('[data-action]')?.dataset.action;
      if (!a) return;
      $('#menu').hidden = true;
      if (a === 'import-xlsx') pickFile('.xlsx', importExcel);
      if (a === 'import-json') pickFile('.json,application/json', importJSON);
      if (a === 'export-json') exportJSON();
      if (a === 'export-csv') exportCSV();
      if (a === 'print') window.print();
      if (a === 'datafile') openFileDialog();
      if (a === 'reset' && confirm(window.SEED ? 'Alle Planungsdaten löschen und Ausgangsdaten (data/seed.js) laden?' : 'Alle Planungsdaten löschen? Danach die Excel neu importieren.')) commit(() => { state = fromSeed(seedData()); }, 'Zurückgesetzt');
    });
    $('#btn-add').addEventListener('click', () => openEdit(null));
    $('#btn-undo').addEventListener('click', undo);
    $('#btn-redo').addEventListener('click', redo);
    $('#zoom').addEventListener('input', (e) => {
      const sc = $('#gantt');
      const centerDay = (sc.scrollLeft + (sc.clientWidth - LABEL_W) / 2) / ui.dw;
      ui.dw = Number(e.target.value); saveUI(); render();
      sc.scrollLeft = centerDay * ui.dw - (sc.clientWidth - LABEL_W) / 2;
    });
    $('#search').addEventListener('input', (e) => { ui.search = e.target.value; saveUI(); render(); });
    $('#room-filter').addEventListener('change', (e) => { ui.room = e.target.value; saveUI(); render(); });
    $('#status-filter').addEventListener('change', (e) => { ui.status = e.target.value; saveUI(); render(); });
    $('#show-room-overlap').addEventListener('change', (e) => { ui.showRoomOverlap = e.target.checked; saveUI(); render(); openConflicts(); });
    $('#btn-today').addEventListener('click', () => {
      if (ui.view !== 'gantt') return;
      $('#gantt').scrollLeft = Math.max(0, (todayDay() - range.r0 - 3) * ui.dw);
    });
    $('#project-start').addEventListener('change', (e) => {
      const nv = e.target.value;
      if (!nv) return render();
      const delta = toDay(nv) - toDay(state.projectStart);
      const planned = state.tasks.filter((t) => t.start);
      const shift = delta && planned.length && confirm(`Projektstart um ${delta} Kalendertage verschieben.\nSollen alle ${planned.length} geplanten Tätigkeiten mitverschoben werden?`);
      commit(() => {
        state.projectStart = nv;
        if (shift) for (const t of planned) t.start = fromDay(nextWork(toDay(t.start) + delta));
      }, shift ? 'Planung verschoben' : 'Projektstart geändert');
    });
    document.addEventListener('keydown', (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
      }
      if (e.key === 'n' && !typing && !e.metaKey && !e.ctrlKey && !document.querySelector('dialog[open]')) { e.preventDefault(); openEdit(null); }
    });
  }

  // ---------------------------------------------------------------- Start
  normalize();
  setupToolbar();
  setupGanttEvents();
  setupTableEvents();
  setupTradesEvents();
  setupDialog();
  render();
  setupFile();
})();
