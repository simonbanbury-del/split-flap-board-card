/*!
 * Split-Flap Board Card for Home Assistant
 * A split-flap message board: typed messages, alert messages, rotating pages
 * built from your own entities, colour-tile pixel art and an optional puzzle mode.
 * MIT licence. No external network requests; everything comes from Home Assistant.
 */
(() => {
  const VERSION = '1.0.1';
  const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$()-+&=;:'\"%,./?°";
  const COLOURS = { R: '#d8433a', O: '#ef8a2b', Y: '#f2c230', G: '#3f9b55', B: '#2f6fc4', V: '#7d4bb0', W: '#f2efe8', K: '#000' };
  const SEQ = CHARS.split('').concat(Object.keys(COLOURS).map(c => '{' + c + '}'));
  const DAY = 86400000;

  const ART = {
    christmas_tree: ["W.........Y.........W.", "...W.....GGG...W......", "........GRGGG.......W.", ".W.....GGGYGRG..W.....", "......GRGGGGGYG.......", "WWWWWWWWWOWWWWWWWWWWWW"],
    snowman: ["BBWBBBBBBBWWWBBBBBWBBB", "BBBBBWBBBWKWKWBBBBBBBB", "BWBBBBBBBWWOWWBBWBBBBB", "BBBBBBBBWWWKWWWBBBBBWB", "BBBWBBBWWWWKWWWWBBBBBB", "WWWWWWWWWWWWWWWWWWWWWW"],
    presents: ["......................", "...RYR......GRG.......", "..RRYRR....GGRGG..BYB.", "..YYYYY....RRRRR..YYY.", "..RRYRR....GGRGG..BYB.", "..RRYRR....GGRGG..BYB."],
    sunset: ["VVVVVVVVVVVVVVVVVVVVVV", "RRRRRRRRRYYYYRRRRRRRRR", "OOOOOOOOYYYYYYOOOOOOOO", "OOOOOOOYYYYYYYYOOOOOOO", "GGGGGOOOOOOOOOOOOGGGGG", "GGGGGGGGGGGGGGGGGGGGGG"],
    plane: ["BBBBBBBBBBBBBBBBBBBBBB", "BBBBBBBBBBWBBBBBBBBBBB", "BWBBBBBBBBWWBBBBBBBBBB", "WWWWWWWWWWWWWWWWWWWBBB", "BWBBBBBBBBWWBBBBBBBBBB", "BBBBBBBBBBWBBBBBBBBBBB"],
    chequered_flag: ["WKWKWKWKWKWKWKWKWKWKWK", "KWKWKWKWKWKWKWKWKWKWKW", "WKWKWKWKWKWKWKWKWKWKWK", "KWKWKWKWKWKWKWKWKWKWKW", "WKWKWKWKWKWKWKWKWKWKWK", "KWKWKWKWKWKWKWKWKWKWKW"],
    night_sky: ["KKKKKWKKKKKKKKKKKYYKKK", "KKWKKKKKKKWKKKKKYYKKKK", "KKKKKKKKWKKKKKKKYYKKWK", "KWKKKKKKKKKKWKKKKYYKKK", "KKKKKKWKKKKKKKKKKKKKKK", "GGGGGGGGGGKGGGGGGGGGGG"],
    rainbow: 'generated',
    confetti: 'generated'
  };
  const SEASONAL = { christmas_tree: 11, snowman: 11, presents: 11 }; // month index (0 = Jan)

  const h31 = s => { let h = 0; for (const c of String(s).toUpperCase().replace(/[^A-Z0-9]/g, '')) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };

  function clean(s) {
    return String(s == null ? '' : s).toUpperCase()
      .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/×/g, 'X')
      .replace(/\{([ROYGBVWK])\}/g, '\u0001$1')
      .split('').filter(c => c === '\u0001' || CHARS.includes(c)).join('')
      .replace(/\u0001([ROYGBVWK])/g, '{$1}');
  }
  const tokens = line => { const out = []; const re = /\{[ROYGBVWK]\}|./g; let m; while ((m = re.exec(line))) out.push(m[0]); return out; };

  class SplitFlapBoardCard extends HTMLElement {
    static getStubConfig() {
      return { pages: [{ type: 'clock' }, { type: 'art' }] };
    }
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this.page = 0; this.lastRot = 0; this.lastKey = ''; this.artIndex = -1;
    }
    setConfig(c) {
      if (!c || typeof c !== 'object') throw new Error('Split-Flap Board Card: configuration missing');
      if (c.pages != null && !Array.isArray(c.pages)) throw new Error('Split-Flap Board Card: "pages" must be a list, e.g. pages: [{type: clock}]');
      if (c.puzzle != null && (typeof c.puzzle !== 'object' || !Array.isArray(c.puzzle.codes))) throw new Error('Split-Flap Board Card: "puzzle" needs a "codes" list');
      ['message_entity', 'event_entity'].forEach(k => { if (c[k] != null && !/^input_text\./.test(String(c[k]))) throw new Error(`Split-Flap Board Card: "${k}" must be an input_text entity`); });
      this.c = Object.assign({
        rows: 6, cols: 22,
        message_entity: null, message_hours: 4,
        event_entity: null, event_minutes: 30,
        rotate_seconds: 45,
        input: 'all',          // all | admin | none
        sound: true,
        pages: [{ type: 'clock' }],
        puzzle: null
      }, c);
      this.c.pages = (this.c.pages || []).filter(p => p && typeof p === 'object');
      this.c.message_hours = +this.c.message_hours || 4; this.c.event_minutes = +this.c.event_minutes || 30; this.c.rotate_seconds = Math.max(5, +this.c.rotate_seconds || 45);
      this.R = Math.max(2, Math.min(12, +this.c.rows || 6));
      this.C = Math.max(8, Math.min(40, +this.c.cols || 22));
      this.cur = Array.from({ length: this.R }, () => Array(this.C).fill(' '));
      this.codes = null; this.flashUntil = 0; this.lastKey = ''; this.lastRot = 0; this.artCache = null;
      if (this.c.puzzle && Array.isArray(this.c.puzzle.codes)) this.codes = this.c.puzzle.codes.filter(p => p && typeof p === 'object').map(p => ({ text: String(p.text || ''), hint: String(p.hint || ''), a: h31(p.answer || '') }));
      this.built = false;
      if (this._h) this.build();
    }
    getCardSize() { return 8; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }
    set hass(h) { this._h = h; try { if (!this.built) this.build(); this.tick(); } catch (e) { console.warn('split-flap-board-card:', e); } }
    connectedCallback() { if (!this.timer) this.timer = setInterval(() => { try { this.tick(); } catch (e) { console.warn('split-flap-board-card:', e); } }, 5000); }
    disconnectedCallback() { clearInterval(this.timer); this.timer = null; cancelAnimationFrame(this.anim); }

    /* ---------- text layout ---------- */
    _wrapText(text) {
      const lines = [];
      String(text).split('|').forEach(part => {
        const words = clean(part).trim().split(/\s+/).filter(Boolean); let cur = [];
        const len = a => a.reduce((n, w) => n + tokens(w).length, 0) + Math.max(0, a.length - 1);
        words.forEach(w => {
          let t = tokens(w);
          while (t.length > this.C) { if (cur.length) { lines.push(cur.join(' ')); cur = []; } lines.push(t.slice(0, this.C).join('')); t = t.slice(this.C); }
          w = t.join(''); if (!w) return;
          if (len(cur.concat([w])) > this.C) { lines.push(cur.join(' ')); cur = [w]; } else cur.push(w);
        });
        lines.push(cur.join(' '));
      });
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      return lines.slice(0, this.R);
    }
    _layoutGrid(lines) {
      const g = Array.from({ length: this.R }, () => Array(this.C).fill(' '));
      const top = Math.max(0, Math.floor((this.R - lines.length) / 2));
      lines.forEach((l, r) => { const t = tokens(l); const left = Math.max(0, Math.floor((this.C - t.length) / 2)); t.forEach((ch, i) => { if (top + r < this.R && left + i < this.C) g[top + r][left + i] = ch; }); });
      return g;
    }
    gridFromText(t) { return this._layoutGrid(this._wrapText(t)); }

    /* ---------- build ---------- */
    canType() {
      const u = this._h && this._h.user; const mode = this.c.input;
      if (!this.c.message_entity || mode === 'none') return false;
      return mode === 'admin' ? !!(u && u.is_admin) : true;
    }
    build() {
      if (!this.c || !this._h) return;
      const S = this.shadowRoot; S.innerHTML = '';
      const style = document.createElement('style');
      style.textContent = `
        :host{display:block}
        .wrap{background:#0b0b0b;border-radius:18px;padding:clamp(10px,2.4cqw,28px);box-shadow:0 10px 40px rgba(0,0,0,.45),inset 0 0 0 1px #222;container-type:inline-size}
        .board{display:grid;grid-template-columns:repeat(${this.C},1fr);gap:clamp(2px,.45cqw,6px)}
        .t{position:relative;aspect-ratio:.78;background:#1b1b1b;border-radius:clamp(2px,.35cqw,5px);display:flex;align-items:center;justify-content:center;
           font:600 clamp(9px,${(68 / this.C).toFixed(2)}cqw,44px)/1 "Helvetica Neue",Helvetica,Arial,sans-serif;color:#f2efe8;overflow:hidden}
        .t::after{content:"";position:absolute;left:0;right:0;top:50%;height:1px;background:rgba(0,0,0,.75)}
        .t.big{font-size:clamp(14px,${(123 / this.C).toFixed(2)}cqw,80px);font-weight:900}
        .t.f{animation:flip .09s ease-in}
        @keyframes flip{0%{transform:scaleY(1)}50%{transform:scaleY(.15);filter:brightness(.6)}100%{transform:scaleY(1)}}
        .meta{display:flex;justify-content:space-between;color:#6f6a63;font:12px system-ui,sans-serif;margin-top:10px;letter-spacing:.04em}
        .meta button{background:none;border:0;color:#8c857c;font:12px system-ui,sans-serif;cursor:pointer;padding:0}
        .bar{display:flex;gap:10px;align-items:center;margin-top:14px;flex-wrap:wrap}
        .bar input{flex:1;min-width:180px;background:#151515;border:1px solid #333;color:#f2efe8;border-radius:10px;padding:12px 14px;font:16px/1.2 system-ui,sans-serif;text-transform:uppercase}
        .bar button{background:#2a2a2a;color:#f2efe8;border:1px solid #3a3a3a;border-radius:10px;padding:11px 16px;font:600 14px system-ui,sans-serif;cursor:pointer}
        .bar button.go{background:#f2c230;color:#111;border-color:#f2c230}
        .bar button:disabled{opacity:.45}
        .note{color:#8c857c;font:13px/1.4 system-ui,sans-serif;margin-top:8px}
        .hide{display:none!important}`;
      S.appendChild(style);
      const el = (tag, props = {}, parent) => { const e = document.createElement(tag); Object.assign(e, props); if (parent) parent.appendChild(e); return e; };

      const wrap = el('div', { className: 'wrap' }, S);
      const board = el('div', { className: 'board' }, wrap);
      this.tiles = [];
      for (let r = 0; r < this.R; r++) { this.tiles.push([]); for (let c = 0; c < this.C; c++) this.tiles[r].push(el('div', { className: 't' }, board)); }
      const meta = el('div', { className: 'meta' }, wrap);
      this.srcEl = el('span', {}, meta);
      try { this.muted = localStorage.getItem('sfb-mute') === '1'; } catch (e) { this.muted = false; }
      if (this.c.sound) {
        const mb = el('button', {}, meta);
        const setM = () => { mb.textContent = this.muted ? '🔇 sound off' : '🔊 sound on'; };
        setM(); mb.onclick = () => { this.muted = !this.muted; try { localStorage.setItem('sfb-mute', this.muted ? '1' : '0'); } catch (e) {} setM(); this.audio(); };
      }

      // puzzle bar
      this.pz = el('div', { className: 'hide' }, S);
      const pb = el('div', { className: 'bar' }, this.pz);
      const ans = el('input', { maxLength: 60, placeholder: 'Type your answer…', autocomplete: 'off' }, pb);
      ans.setAttribute('enterkeyhint', 'go');
      el('button', { className: 'go', textContent: 'Check', onclick: () => this.check(ans) }, pb);
      this.hintBtn = el('button', { textContent: 'Hint', onclick: () => this.hint() }, pb);
      ans.addEventListener('keydown', e => { if (e.key === 'Enter') this.check(ans); });
      this.pzNote = el('div', { className: 'note' }, this.pz);

      // message bar
      if (this.canType()) {
        const mbar = el('div', { className: 'bar' }, S);
        const inp = el('input', { maxLength: 132, placeholder: 'Type a message for the board…', autocomplete: 'off' }, mbar);
        inp.setAttribute('enterkeyhint', 'send');
        const send = () => { const v = inp.value.trim(); if (!v) return; this._h.callService('input_text', 'set_value', { entity_id: this.c.message_entity, value: v.slice(0, 255) }); inp.value = ''; inp.blur(); };
        el('button', { className: 'go', textContent: 'Send', onclick: send }, mbar);
        el('button', { textContent: 'Clear', onclick: () => { this._h.callService('input_text', 'set_value', { entity_id: this.c.message_entity, value: ' ' }); this.lastRot = 0; } }, mbar);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
        if (this.codes && this.c.puzzle && this.c.puzzle.stage_entity && this._h.user && this._h.user.is_admin) {
          this.pzBtn = el('button', { onclick: () => this.togglePuzzle() }, mbar);
        }
        el('div', { className: 'note', textContent: `Messages show for ${this.c.message_hours} hours. Use | for a new line and {R} {O} {Y} {G} {B} {V} {W} {K} for colour tiles.` }, S);
      }
      this.addEventListener('pointerdown', () => this.audio(), { passive: true });
      this.built = true;
    }

    /* ---------- sound ---------- */
    audio() {
      if (this.ac || !this.c.sound) return;
      try {
        this.ac = new (window.AudioContext || window.webkitAudioContext)();
        const n = Math.floor(this.ac.sampleRate * 0.025); const buf = this.ac.createBuffer(1, n, this.ac.sampleRate); const d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
        this.buf = buf;
      } catch (e) {}
    }
    clack() {
      if (this.muted || !this.ac || !this.buf) return; const now = performance.now(); if (now - (this.lastClack || 0) < 28) return; this.lastClack = now;
      try {
        if (this.ac.state === 'suspended') this.ac.resume();
        const s = this.ac.createBufferSource(); s.buffer = this.buf; s.playbackRate.value = 0.8 + Math.random() * 0.5;
        const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200 + Math.random() * 1200; f.Q.value = 0.9;
        const g = this.ac.createGain(); g.gain.value = 0.35; s.connect(f).connect(g).connect(this.ac.destination); s.start();
      } catch (e) {}
    }

    /* ---------- drawing ---------- */
    paint(r, c, ch, flip) {
      const t = this.tiles[r][c]; const m = /^\{([ROYGBVWK])\}$/.exec(ch);
      if (m) { t.textContent = ''; t.style.background = COLOURS[m[1]]; t.style.boxShadow = m[1] === 'K' ? 'inset 0 0 0 2px #5a5a5a' : ''; }
      else { t.textContent = ch === ' ' ? '' : ch; t.style.background = ''; t.style.boxShadow = ''; }
      t.classList.toggle('big', ch === '.' || ch === '-');
      if (flip) { t.classList.remove('f'); void t.offsetWidth; t.classList.add('f'); }
    }
    show(grid) {
      const key = grid.map(r => r.join('')).join('\n'); if (key === this.lastKey) return; this.lastKey = key;
      cancelAnimationFrame(this.anim);
      const jobs = [];
      for (let r = 0; r < this.R; r++) for (let c = 0; c < this.C; c++) {
        const from = SEQ.indexOf(this.cur[r][c]), to = SEQ.indexOf(grid[r][c]); if (from === to) continue;
        jobs.push({ r, c, pos: from < 0 ? 0 : from, left: (to - Math.max(from, 0) + SEQ.length) % SEQ.length || SEQ.length, to: grid[r][c], next: performance.now() + c * 35 + r * 20 + Math.random() * 120 });
      }
      if (!jobs.length) return;
      const run = now => {
        let active = false;
        for (const j of jobs) {
          if (j.left <= 0) continue; active = true; if (now < j.next) continue;
          j.pos = (j.pos + 1) % SEQ.length; j.left--; const ch = j.left <= 0 ? j.to : SEQ[j.pos];
          this.cur[j.r][j.c] = ch; this.paint(j.r, j.c, ch, true); this.clack(); j.next = now + 55;
        }
        if (active) this.anim = requestAnimationFrame(run);
      };
      this.anim = requestAnimationFrame(run);
    }

    /* ---------- helpers ---------- */
    st(id) { const s = this._h && id && this._h.states[id]; return s && !['unknown', 'unavailable'].includes(s.state) ? s : null; }
    fresh(id, ms) { const s = this.st(id); if (!s || !String(s.state).trim()) return null; return Date.now() - Date.parse(s.last_changed) < ms ? s.state : null; }
    fill(text) {
      // {sensor.x} -> state, {sensor.x.attribute} -> attribute; colour codes like {R} are left alone
      let missing = false;
      const out = String(text).replace(/\{([a-z_]+\.[a-z0-9_]+)((?:\.[a-zA-Z0-9_]+)*)\}/g, (m, id, path) => {
        const s = this.st(id); if (!s) { missing = true; return ''; }
        let v = path ? path.slice(1).split('.').reduce((o, k) => (o == null ? o : o[k]), s.attributes) : s.state;
        if (v == null) { missing = true; return ''; }
        return Array.isArray(v) ? v.join(' ') : String(v);
      });
      return { out, missing };
    }

    /* ---------- pages ---------- */
    pageClock(p) {
      const tz = (this._h.config && this._h.config.time_zone) || undefined; const d = new Date();
      const f = o => new Intl.DateTimeFormat(p.locale || 'en-GB', Object.assign({ timeZone: tz }, o)).format(d);
      let wx = ''; const w = this.st(p.weather_entity);
      if (w) wx = `${Math.round(w.attributes.temperature)}° ${String(w.state).replace('partlycloudy', 'partly cloudy').replace('clear-night', 'clear').replace(/-/g, ' ')}`;
      return `${f({ weekday: 'long' })}|${f({ day: 'numeric', month: 'long' })}||${f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}|${wx}`;
    }
    pageText(p) { const { out, missing } = this.fill(p.text || ''); return missing && p.hide_if_unavailable !== false ? null : out; }
    pageFlights(p) {
      const s = this.st(p.entity || 'sensor.flightradar24_current_in_area');
      const L = ((s && s.attributes.flights) || []).filter(f => !f.on_ground); if (!L.length) return null;
      const f = L.slice().sort((a, b) => (a.distance || 99) - (b.distance || 99))[0]; const cut = x => clean(x || '').slice(0, this.C);
      const who = cut(`${f.flight_number || f.callsign || ''} ${f.airline_short || f.airline || ''}`.trim());
      const o = f.airport_origin_city, d = f.airport_destination_city; const route = cut(o && d ? `${o} TO ${d}` : o ? `FROM ${o}` : d ? `TO ${d}` : '');
      const alt = f.altitude ? Math.round(f.altitude / 100) * 100 : 0; const unit = p.distance_unit || 'KM';
      return `${p.title || 'OVERHEAD NOW'}||${who}|${route}|${cut(f.aircraft_model || f.aircraft_code || '')}|${cut(`${alt.toLocaleString('en-GB')} FT ${Math.round(f.distance || 0)} ${unit} AWAY`)}`;
    }
    pageArt(p) {
      if (this.artFor === this.lastRot && this.artCache) return this.artCache;
      const month = new Date().getMonth();
      const custom = p.custom || {};
      let names = p.designs || Object.keys(ART).concat(Object.keys(custom));
      names = names.filter(n => (ART[n] || custom[n]) && (SEASONAL[n] == null || SEASONAL[n] === month || (p.designs && !p.seasonal)));
      if (!names.length) return null;
      this.artIndex = (this.artIndex + 1) % names.length; const n = names[this.artIndex]; const C = 'ROYGBV';
      let rows;
      if (n === 'rainbow') rows = [...Array(this.R)].map((_, r) => [...Array(this.C)].map((_, c) => C[Math.floor((c + r) / 3) % 6]).join(''));
      else if (n === 'confetti') rows = [...Array(this.R)].map(() => [...Array(this.C)].map(() => Math.random() < .45 ? 'ROYGBVW'[Math.floor(Math.random() * 7)] : '.').join(''));
      else rows = custom[n] || ART[n];
      const grid = Array.from({ length: this.R }, (_, r) => Array.from({ length: this.C }, (_, c) => { const ch = (rows[r] || '')[c]; return ch && COLOURS[ch] ? '{' + ch + '}' : ' '; }));
      this.artFor = this.lastRot; this.artCache = { grid }; return this.artCache;
    }
    renderPage(p) {
      try {
        switch (p && p.type) {
          case 'clock': return this.pageClock(p);
          case 'text': return this.pageText(p);
          case 'flightradar24': return this.pageFlights(p);
          case 'art': return this.pageArt(p);
          default: return null;
        }
      } catch (e) { return null; }
    }

    /* ---------- puzzle ---------- */
    stage() { const s = this.c.puzzle && this.st(this.c.puzzle.stage_entity); return s ? Math.round(+s.state) : 0; }
    since() { const s = this.c.puzzle && this.st(this.c.puzzle.stage_entity); return s ? Date.parse(s.last_changed) : Date.now(); }
    hintMs() { return (+(this.c.puzzle && this.c.puzzle.hint_minutes) || 5) * 60000; }
    setStage(v) { this._h.callService('input_number', 'set_value', { entity_id: this.c.puzzle.stage_entity, value: v }); }
    togglePuzzle() { const st = this.stage(); this.setStage(st >= 1 && st <= this.codes.length ? 0 : 1); }
    flash(txt, ms) { this.flashTxt = txt; this.flashUntil = Date.now() + ms; this.tick(); setTimeout(() => this.tick(), ms + 50); }
    check(inp) {
      const st = this.stage(); if (!this.codes || st < 1 || st > this.codes.length) return;
      const v = inp.value.trim(); if (!v) return; inp.value = ''; inp.blur();
      if (h31(v) === this.codes[st - 1].a) {
        const last = st === this.codes.length;
        this.flash(last ? '{G}{G}{G} CORRECT {G}{G}{G}' : `{G}{G}{G} CORRECT {G}{G}{G}||ON TO CODE ${st + 1}`, 4500);
        setTimeout(() => this.setStage(st + 1), 4500);
      } else this.flash('{R}{R} NOT QUITE {R}{R}||TRY AGAIN', 3500);
    }
    hint() { const st = this.stage(); if (!this.codes || st < 1 || st > this.codes.length || Date.now() - this.since() < this.hintMs()) return; const h = this.codes[st - 1].hint; if (h) this.flash(h, 20000); }

    /* ---------- main loop ---------- */
    tick() {
      if (!this._h || !this.built) return;
      const st = this.stage(), n = this.codes ? this.codes.length : 0, play = n && st >= 1 && st <= n;
      this.pz.classList.toggle('hide', !play);
      if (this.pzBtn) this.pzBtn.textContent = play ? 'Stop puzzle' : '🕵️ Puzzle';
      if (play) {
        const ready = Date.now() - this.since() >= this.hintMs();
        this.hintBtn.disabled = !ready || !this.codes[st - 1].hint;
        this.hintBtn.textContent = ready ? 'Hint' : `Hint in ${Math.ceil((this.hintMs() - (Date.now() - this.since())) / 60000)} min`;
        this.pzNote.textContent = `Code ${st} of ${n}. Spaces and capitals don't matter.`;
      }
      if (this.flashUntil && Date.now() < this.flashUntil) { this.show(this.gridFromText(this.flashTxt)); return; }
      if (play) { this.show(this.gridFromText(this.codes[st - 1].text)); this.srcEl.textContent = `PUZZLE · CODE ${st} OF ${n}`; return; }
      if (n && st === n + 1 && Date.now() - this.since() < 3 * 3600000) { this.show(this.gridFromText(this.c.puzzle.finale || '{G}{G}{G}{G}{G}{G}|ALL CODES CRACKED|{G}{G}{G}{G}{G}{G}')); this.srcEl.textContent = 'PUZZLE COMPLETE'; return; }

      const msg = this.fresh(this.c.message_entity, this.c.message_hours * 3600000);
      if (msg) { this.show(this.gridFromText(msg)); this.srcEl.textContent = 'MESSAGE'; return; }
      const ev = this.fresh(this.c.event_entity, this.c.event_minutes * 60000);
      if (ev) { this.show(this.gridFromText(String(ev).replace(/\s*[·•]\s*/g, '|'))); this.srcEl.textContent = 'ALERT'; return; }

      const P = this.c.pages || [];
      if (!P.length) return;
      if (Date.now() - this.lastRot > this.c.rotate_seconds * 1000) {
        this.lastRot = Date.now();
        for (let k = 0; k < P.length; k++) { this.page = (this.page + 1) % P.length; if (this.renderPage(P[this.page])) break; }
      }
      const out = this.renderPage(P[this.page]);
      if (out) this.show(out.grid ? out.grid : this.gridFromText(out));
      this.srcEl.textContent = '';
    }
  }

  if (!customElements.get('split-flap-board-card')) customElements.define('split-flap-board-card', SplitFlapBoardCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'split-flap-board-card', name: 'Split-Flap Board Card', description: 'A split-flap message board with messages, alerts, rotating pages and pixel art.', preview: true });
  console.info(`%c SPLIT-FLAP-BOARD-CARD %c ${VERSION} `, 'background:#111;color:#f2c230;font-weight:700', 'background:#f2c230;color:#111');
})();
