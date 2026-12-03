/* Intervall-Timer für alle Einheiten.
 * Lädt workouts/<id>.js anhand von ?w=<id>. Die Datei ruft WORKOUT({...}) auf.
 */
(function () {
  const $ = id => document.getElementById(id);
  const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const id = new URLSearchParams(location.search).get("w") || "";
  if (!/^[a-z0-9-]+$/.test(id)) { fail("Keine Einheit ausgewählt."); return; }

  window.WORKOUT = w => start(w);
  const sc = document.createElement("script");
  sc.src = "workouts/" + id + ".js?v=44";
  sc.onerror = () => fail("Diese Einheit gibt es nicht.");
  document.head.appendChild(sc);

  function fail(msg) {
    $("title").textContent = msg;
    document.querySelector(".grid").hidden = true;
    $("meta").innerHTML = '<a href="./">Zur Übersicht</a>';
  }

  function start(W) {
    const VID = W.videos;
    const vurl = x => `https://youtu.be/${VID[x.k].id}?t=${x.t}`;
    const segEnd = x => x.e || x.t + 40;
    document.title = W.title;
    $("title").textContent = W.title;

    /* Eigene Zeiten: Die App merkt sich, wann eine Übung oder Pause mit „Weiter“ vorzeitig beendet wurde,
       und schlägt daraus kürzere Zeiten vor. Gespeichert nur auf diesem Gerät. */
    const LK = "bt-log:" + W.id, AK = "bt-adj:" + W.id;
    const load = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
    const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
    let LOG = load(LK); const ADJ = load(AK);
    const wKey = s => "w:" + (s.fig || s.n), pKey = p => "p:" + p.name;
    const keyOf = e => e.type === "work" ? wKey(e.s) : (e.adj ? pKey(e.p) : null);

    /* Zeitleiste */
    const TL = [], PLAN = [];
    W.parts.forEach((p, pi) => {
      const rounds = p.rounds || 1;
      PLAN.push({ part: p, items: [] });
      for (let r = 1; r <= rounds; r++) {
        p.steps.forEach((s, si) => {
          let dur = ADJ[pKey(p)] || p.prep, label = p.prep >= 30 ? "Pause" : "Wechsel", adj = true;
          if (TL.length === 0) { dur = 20; label = "Bereit machen"; adj = false; }
          else if (si === 0 && r > 1) { dur = p.roundRest || 60; label = "Rundenpause"; adj = false; }
          else if (si === 0) { label = "Pause"; }
          const i0 = TL.length;
          TL.push({ type: "prep", dur, s, p, r, rounds, label, adj });
          TL.push({ type: "work", dur: ADJ[wKey(s)] || s.work || p.work, s, p, r, rounds });
          if (r === 1) PLAN[pi].items.push({ s, idx: i0 });
        });
      }
    });
    TL.push({ type: "done", dur: 0 });
    const TOTAL = TL.reduce((a, e) => a + e.dur, 0);
    const before = []; { let acc = 0; TL.forEach((e, i) => { before[i] = acc; acc += e.dur; }); }

    $("meta").textContent = `${W.subtitle ? W.subtitle + " · " : ""}${Math.round(TOTAL / 60)} Min.`;
    $("src").innerHTML = "Videos: " + Object.values(VID).map(v => `<a href="https://youtu.be/${esc(v.id)}" target="_blank" rel="noopener">${esc(v.name)}</a>`).join(" · ") +
      ". Die Figur zeigt die Bewegung schematisch, der orange Ring die Stelle, auf die man achtet. Mit „Video“ läuft der Ausschnitt aus dem Originalvideo. Tipp dafür: Seite ein, zwei Minuten vorher öffnen, dann ist die YouTube-Werbung durch.";

    const dur = x => x < 60 ? `${x} Sek.` : (x % 60 ? fmt(x) + " Min." : `${x / 60} Min.`);
    const stepTime = (s, p) => { const w = ADJ[wKey(s)] || s.work || p.work; return (p.rounds > 1 ? `${p.rounds} × ` : "") + dur(w) + (ADJ[wKey(s)] ? " *" : ""); };
    const planned = k => { const e = TL.find(x => keyOf(x) === k); return e ? e.dur : 0; };
    const nameOf = k => { const e = TL.find(x => keyOf(x) === k); return !e ? k : e.type === "work" ? e.s.n : `Pausen dazwischen (${e.p.name})`; };
    function suggestions() {
      const out = [];
      Object.entries(LOG).forEach(([k, a]) => {
        const pl = planned(k); if (!pl || !a.some(x => x < pl - 2)) return;
        const last = a.slice(-4).slice().sort((x, y) => x - y), med = last[Math.floor((last.length - 1) / 2)];
        const sug = Math.max(10, Math.ceil(med / 5) * 5);
        if (sug <= pl - 5) out.push({ k, pl, sug, n: a.filter(x => x < pl - 2).length });
      });
      return out;
    }
    function renderTune() {
      const sg = suggestions(), has = Object.keys(ADJ).length > 0, box = $("tune");
      box.hidden = !sg.length && !has;
      if (box.hidden) return;
      $("tuneList").innerHTML = sg.map(x => `<li><span>${esc(nameOf(x.k))}</span><b>${dur(x.pl)} → ${dur(x.sug)}</b></li>`).join("");
      $("tuneTxt").textContent = sg.length
        ? "Hier habt ihr vorzeitig auf „Weiter“ gedrückt. Vorschlag für kürzere Zeiten:"
        : "Diese Einheit läuft mit euren angepassten Zeiten (im Ablauf mit * markiert).";
      $("tuneApply").hidden = !sg.length; $("tuneReset").hidden = !has;
      $("tuneCopy").hidden = !has && !sg.length;
    }

    /* Rückmeldung: nach jeder Übung kurz „leicht / passt / schwer“, am Ende Gesamteindruck und Notiz.
       Gespeichert nur auf diesem Gerät (letzte 30 Durchläufe). */
    const FK = "bt-fb:" + W.id, RT = { 1: "zu leicht", 2: "passt", 3: "zu schwer" };
    let HIST = (() => { try { const a = JSON.parse(localStorage.getItem(FK)); return Array.isArray(a) ? a : []; } catch (e) { return []; } })();
    let SESS = null;
    function sess() { if (!SESS) SESS = { t: Date.now(), ex: {}, all: 0, note: "" }; return SESS; }
    function saveFb() { if (SESS && !HIST.includes(SESS)) { HIST.push(SESS); HIST = HIST.slice(-30); } try { localStorage.setItem(FK, JSON.stringify(HIST)); } catch (e) {} }
    const lastRating = k => { for (let i = HIST.length - 1; i >= 0; i--) if (HIST[i].ex && HIST[i].ex[k]) return HIST[i].ex[k]; return 0; };
    const thumb = s => s.fig && window.CLIPS && CLIPS[s.fig] ? `assets/thumbs/${s.fig}.jpg` : "";

    /* Übersicht vor dem Start */
    const nEx = PLAN.reduce((a, g) => a + g.items.length, 0);
    $("facts").innerHTML = [`<b>${Math.round(TOTAL / 60)}</b> Min.`, `<b>${PLAN.length}</b> Teile`, `<b>${nEx}</b> Übungen`].map(x => `<span>${x}</span>`).join("");
    if (W.subtitle) $("facts").insertAdjacentHTML("beforeend", `<span class="sub">${esc(W.subtitle)}</span>`);
    $("parts").innerHTML = PLAN.map(g => {
      const secs = TL.filter(e => e.p === g.part).reduce((a, e) => a + e.dur, 0);
      return `<span><i>${esc(g.part.name)}</i><b>${fmt(secs)}</b></span>`;
    }).join("");

    /* Ablauf-Liste */
    const box = $("planList");
    function buildPlan() {
      box.innerHTML = "";
      PLAN.forEach(g => {
        const d = document.createElement("div"); d.className = "part";
        const secs = TL.filter(e => e.p === g.part).reduce((a, e) => a + e.dur, 0);
        d.innerHTML = `<h3><span>${esc(g.part.name)}${g.part.rounds ? ` · ${g.part.rounds} Runden` : ""}</span><em>${fmt(secs)}</em></h3>`;
        const ol = document.createElement("ol");
        g.items.forEach(it => {
          const li = document.createElement("li"); li.dataset.idx = it.idx;
          const lr = lastRating(wKey(it.s)), th = thumb(it.s);
          li.innerHTML = `<button class="jump" type="button">` +
            (th ? `<img class="th" src="${th}" alt="" loading="lazy" width="160" height="90">` : `<span class="th"></span>`) +
            `<span class="jtxt"><span class="jn">${esc(it.s.n)}</span><span class="jd">${esc(it.s.dose)}</span>` +
            (lr && lr !== 2 ? `<span class="fbtag r${lr}">zuletzt ${RT[lr]}</span>` : "") + `</span>` +
            `<span class="jt">${esc(stepTime(it.s, g.part))}</span></button>`;
          li.querySelector(".jump").addEventListener("click", () => openSheet(it));
          ol.appendChild(li);
        });
        d.appendChild(ol); box.appendChild(d);
      });
    }
    buildPlan();

    /* Übung vorher ansehen */
    let sheetIt = null;
    function openSheet(it) {
      if (running) { go(it.idx); return; }
      sheetIt = it; const s = it.s, v = $("shVid"), clip = s.fig && window.CLIPS && CLIPS[s.fig];
      $("shName").textContent = s.n; $("shDose").textContent = [s.dose, stepTime(s, it.p || TL[it.idx].p)].filter(Boolean).join(" · ");
      $("shHow").textContent = s.how || ""; $("shFocus").textContent = s.focus || ""; $("shFocusP").hidden = !s.focus;
      $("shLight").textContent = s.light || ""; $("shLightP").hidden = !s.light;
      $("shYT").href = vurl(s.v);
      v.hidden = !clip; if (clip) { v.poster = thumb(s); v.src = clip; const pr = v.play(); pr && pr.catch && pr.catch(() => {}); } else v.removeAttribute("src");
      const d = $("sheet"); try { d.showModal(); } catch (e) { d.setAttribute("open", ""); }
    }
    function closeSheet() { const d = $("sheet"); try { $("shVid").pause(); } catch (e) {} try { d.close(); } catch (e) { d.removeAttribute("open"); } }
    $("shClose").addEventListener("click", closeSheet);
    $("sheet").addEventListener("click", ev => { if (ev.target === $("sheet")) closeSheet(); });
    $("sheet").addEventListener("close", () => { try { $("shVid").pause(); } catch (e) {} });
    $("shStart").addEventListener("click", () => { const it = sheetIt; closeSheet(); if (it) { go(it.idx); if (!running) toggle(); } });

    /* Ton & Ansage */
    let actx = null, sound = true, speech = false;
    function beep(f = 880, d = .12, when = 0) {
      if (!sound) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.type = "sine";
        const t = actx.currentTime + when;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + .02);
      } catch (e) {}
    }
    function say(t) { if (!speech) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = "de-DE"; u.rate = 1.02; speechSynthesis.speak(u); } catch (e) {} }

    /* Bildschirm wach halten */
    let wl = null, running = false;
    async function lock() { try { wl = await navigator.wakeLock?.request("screen"); } catch (e) {} }
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && running) lock(); });

    /* Videoausschnitte: ein Player pro Video, alle schon beim Öffnen geladen.
       So läuft YouTube-Werbung vor dem Training im Hintergrund und nicht in den Pausen.
       Jeder Player wiederholt stumm seinen Abschnitt; sichtbar ist nur der aktive. */
    const firstSeg = {};
    TL.forEach(e => { if (e.s && !firstSeg[e.s.v.k]) firstSeg[e.s.v.k] = e.s.v; });
    const P = {};          // k -> { yt, seg, ok, box }
    let ytOk = false, curV = null;
    window.onYouTubeIframeAPIReady = () => {
      Object.keys(firstSeg).forEach(k => {
        const box = document.createElement("div"); box.className = "yp";
        const inner = document.createElement("div"); box.appendChild(inner);
        $("player").appendChild(box);
        const rec = P[k] = { seg: firstSeg[k], ok: false, box };
        rec.yt = new YT.Player(inner, {
          host: "https://www.youtube-nocookie.com", width: "100%", height: "100%", videoId: VID[k].id,
          playerVars: { rel: 0, playsinline: 1, modestbranding: 1, mute: 1, autoplay: 1, controls: 1, iv_load_policy: 3, start: firstSeg[k].t },
          events: {
            onReady: ev => {
              rec.ok = true; ev.target.mute(); ev.target.playVideo();
              if (!ytOk) { ytOk = true; render(); }
              else if (curV && curV.k === k) show(curV);
            },
            onStateChange: ev => { if (ev.data === 0) { ev.target.seekTo(rec.seg.t, true); ev.target.playVideo(); } }
          }
        });
      });
    };
    let ytLoading = false;
    function loadYT() { if (ytLoading) return; ytLoading = true; const ys = document.createElement("script"); ys.src = "https://www.youtube.com/iframe_api"; ys.async = true; document.head.appendChild(ys); }

    /* Ansicht: animierte Figur (Standard) oder Videoausschnitt */
    const fig = window.FigurePlayer && window.FIGS ? FigurePlayer($("figc")) : null;
    let mode = "fig";
    try { if (localStorage.getItem("bt-mode") === "vid") mode = "vid"; } catch (e) {}
    function setMode(m) {
      mode = m; try { localStorage.setItem("bt-mode", m); } catch (e) {}
      $("mFig").setAttribute("aria-pressed", m === "fig"); $("mVid").setAttribute("aria-pressed", m === "vid");
      if (m === "vid") loadYT();
      Object.values(P).forEach(r => { try { r.ok && (m === "vid" ? r.yt.playVideo() : r.yt.pauseVideo()); } catch (e) {} });
      render();
    }
    $("mFig").addEventListener("click", () => setMode("fig"));
    $("mVid").addEventListener("click", () => setMode("vid"));
    function show(x) {
      const rec = P[x.k];
      Object.values(P).forEach(r => r.box.classList.toggle("on", r === rec));
      if (!rec || !rec.ok) return;
      rec.seg = x;
      try { rec.yt.mute(); rec.yt.seekTo(x.t, true); rec.yt.playVideo(); } catch (e) {}
    }
    function cue(x) {
      if (!ytOk) return;
      if (curV && curV.k === x.k && curV.t === x.t) return;
      curV = x; show(x);
    }
    setInterval(() => {
      if (mode !== "vid") return;
      Object.values(P).forEach(r => {
        if (!r.ok) return;
        try {
          const st = r.yt.getPlayerState(), t = r.yt.getCurrentTime();
          if (st === 1 && (t > segEnd(r.seg) - .3 || t < r.seg.t - 2)) r.yt.seekTo(r.seg.t, true);
          if (st === 2 || st === 5) r.yt.playVideo();
        } catch (e) {}
      });
    }, 500);

    /* Zustand */
    let idx = 0, rem = TL[0].dur, last = 0, swDone = false, lastSec = null;
    const C = 2 * Math.PI * 88; $("fgc").style.strokeDasharray = C;

    function render() {
      const e = TL[idx], st = $("stage");
      $("alert").hidden = true;
      if (e.type === "done") {
        st.dataset.ph = "done"; document.body.dataset.ph = "done"; $("chip").textContent = "Geschafft"; $("partl").textContent = "";
        $("lead").textContent = "Gut gemacht"; $("name").textContent = "Einheit beendet";
        const ns = suggestions().length;
        $("dose").textContent = `${Math.round(TOTAL / 60)} Minuten` + (ns ? ` · ${ns} Zeiten können kürzer, Vorschlag im Ablauf` : "");
        renderTune();
        $("explain").hidden = true; $("media").hidden = true; $("nextl").hidden = true; $("fbq").hidden = true; setTraining(false); showSummary(); $("num").textContent = "✓"; $("ringsub").textContent = "";
        $("play").textContent = "Start"; running = false;
        Object.values(P).forEach(r => { try { r.ok && r.yt.pauseVideo(); } catch (err) {} });
        markPlan(); update(); return;
      }
      $("explain").hidden = false; $("media").hidden = false;
      const s = e.s, isW = e.type === "work";
      st.dataset.ph = isW ? "work" : (e.label === "Wechsel" ? "switch" : "rest"); document.body.dataset.ph = st.dataset.ph;
      $("chip").textContent = isW ? "Übung" : e.label;
      $("partl").textContent = e.p.name + (e.rounds > 1 ? ` · Runde ${e.r}/${e.rounds}` : "");
      $("lead").textContent = isW ? "Jetzt" : "Als Nächstes";
      $("name").textContent = s.n; $("dose").textContent = s.dose || "";
      $("how").textContent = s.how || "";
      $("focus").textContent = s.focus || ""; $("focusP").hidden = !s.focus;
      $("light").textContent = s.light || ""; $("lightP").hidden = !s.light;
      let nx = null; if (isW) for (let j = idx + 1; j < TL.length; j++) { if (TL[j].type === "work" && TL[j].s !== s) { nx = TL[j]; break; } if (TL[j].type === "done") break; }
      $("nextl").hidden = !nx; $("nextl").textContent = nx ? "Danach: " + nx.s.n : "";
      const pw = !isW && idx > 0 && TL[idx - 1].type === "work" ? TL[idx - 1] : null;
      fbFor = pw ? wKey(pw.s) : null;
      $("fbq").hidden = !pw;
      if (pw) { $("fbqQ").textContent = `Wie war „${pw.s.n}“?`; markSeg($("fbSeg"), SESS && SESS.ex[fbFor]); }
      const hasFig = !!(fig && s.fig && FIGS[s.fig]);
      const showFig = hasFig && mode === "fig";
      $("figbox").hidden = !showFig; $("player").hidden = showFig || !ytOk;
      document.querySelector(".viewsw").hidden = !hasFig;
      // Gibt es zur Figur einen fertigen Videoclip (assets/clips.js), läuft der statt der Animation
      const clip = showFig && window.CLIPS && CLIPS[s.fig];
      const cv = $("clipv");
      if (cv) {
        cv.hidden = !clip; $("figc").hidden = !!clip;
        if (clip) { if (cv.dataset.src !== clip) { cv.dataset.src = clip; cv.src = clip; } const pr = cv.play(); if (pr && pr.catch) pr.catch(() => {}); }
        else { try { cv.pause(); } catch (err) {} }
      }
      if (showFig && !clip) fig.set(FIGS[s.fig]);
      if (!hasFig && mode === "fig") loadYT();
      const a = $("vid"); a.href = vurl(s.v); a.classList.toggle("small", isW || ytOk || showFig);
      $("vidt").textContent = (ytOk || showFig) ? "Auf YouTube öffnen" : (isW ? "Video" : "Video ansehen ab " + fmt(s.v.t));
      $("vids").textContent = " " + VID[s.v.k].name;
      $("ringsub").textContent = isW ? (s.work ? "Sek." : (e.p.workLabel || "Sek.")) : "Pause";
      if (!showFig) cue(s.v);
      markPlan(); update();
    }
    let fbFor = null;
    function markSeg(seg, v) { seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.v === v))); }
    $("fbSeg").addEventListener("click", ev => {
      const b = ev.target.closest("button"); if (!b || !fbFor) return;
      const S = sess(), v = +b.dataset.v; S.ex[fbFor] = S.ex[fbFor] === v ? 0 : v; saveFb(); markSeg($("fbSeg"), S.ex[fbFor]);
    });
    /* Ablage auf dem Server: Google-Tabelle über Apps Script (assets/config.js).
       Jede fertige Einheit kommt in eine Warteschlange und wird gesendet, sobald Internet da ist. */
    const URL_FB = (window.BT_CONFIG && BT_CONFIG.feedbackUrl) || "", QK = "bt-outbox";
    let DEV = ""; try { DEV = localStorage.getItem("bt-device") || ""; if (!DEV) { DEV = Math.random().toString(36).slice(2, 10); localStorage.setItem("bt-device", DEV); } } catch (e) {}
    const loadQ = () => { try { const a = JSON.parse(localStorage.getItem(QK)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const saveQ = q => { try { localStorage.setItem(QK, JSON.stringify(q.slice(-50))); } catch (e) {} };
    function submit(S) {
      saveFb();
      const items = PLAN.flatMap(g => g.items.map(it => ({ it, p: g.part })));
      const pay = { v: 1, id: S.t + "-" + DEV, workout: W.id, title: W.title, date: new Date(S.t).toISOString(), device: DEV,
        overall: S.all ? ["zu leicht", "genau richtig", "zu schwer"][S.all - 1] : "", note: S.note || "", minutes: Math.round(TOTAL / 60),
        exercises: items.map(({ it, p }) => { const k = wKey(it.s), sk = S.skip && S.skip[k];
          return { name: it.s.n, part: p.name, rating: S.ex[k] ? RT[S.ex[k]] : "", planned: TL[it.idx + 1].dur, stoppedAt: sk ? sk[0] : "" }; }),
        pauses: Object.entries(S.skip || {}).filter(([k]) => k.startsWith("p:")).map(([k, v]) => ({ part: k.slice(2), stoppedAt: v[0], planned: v[1] })) };
      const q = loadQ().filter(x => x.id !== pay.id); q.push(pay); saveQ(q); flush();
    }
    let flushing = false;
    async function flush() {
      if (!URL_FB || flushing || !navigator.onLine) return; flushing = true;
      try {
        for (const pay of loadQ()) {
          await fetch(URL_FB, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(pay) });
          saveQ(loadQ().filter(x => x.id !== pay.id));
        }
      } catch (e) {} finally { flushing = false; }
    }
    addEventListener("online", flush); flush();

    /* Zusammenfassung am Ende */
    function showSummary() {
      const S = sess(); D.body.classList.add("finished");
      $("sumTitle").textContent = "Geschafft!";
      $("sumSub").textContent = `${Math.round(TOTAL / 60)} Minuten ${W.title}. Kurze Rückmeldung hilft, die Einheit anzupassen.`;
      markSeg($("allSeg"), S.all);
      const items = PLAN.flatMap(g => g.items);
      $("sumList").innerHTML = items.map(it => { const k = wKey(it.s);
        return `<li data-k="${esc(k)}"><span class="sn">${esc(it.s.n)}</span><div class="seg sm" role="group" aria-label="${esc(it.s.n)}">` +
          [1, 2, 3].map(v => `<button type="button" data-v="${v}" aria-pressed="${S.ex[k] === v}">${["Leicht", "Passt", "Schwer"][v - 1]}</button>`).join("") + `</div></li>`; }).join("");
      $("sumNote").value = S.note || ""; $("sumCopy").textContent = "Kopieren";
      $("sumMore").open = Object.values(S.ex).some(Boolean);
      $("sumSaved").textContent = URL_FB ? "Wird auf diesem Gerät gespeichert und mit „Fertig“ anonym an die Auswertung gesendet." : "Wird auf diesem Gerät gespeichert.";
      scrollTo(0, 0);
    }
    $("sumList").addEventListener("click", ev => {
      const b = ev.target.closest("button"), li = ev.target.closest("li"); if (!b || !li) return;
      const S = sess(), k = li.dataset.k, v = +b.dataset.v; S.ex[k] = S.ex[k] === v ? 0 : v; saveFb(); markSeg(li.querySelector(".seg"), S.ex[k]);
    });
    $("allSeg").addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b) return; const S = sess(); S.all = S.all === +b.dataset.v ? 0 : +b.dataset.v; saveFb(); markSeg($("allSeg"), S.all); });
    $("sumNote").addEventListener("input", () => { sess().note = $("sumNote").value.slice(0, 2000); saveFb(); });
    $("sumDone").addEventListener("click", () => { submit(sess()); D.body.classList.remove("finished"); SESS = null; go(0); buildPlan(); renderTune(); markPlan(); scrollTo(0, 0); });
    $("sumCopy").addEventListener("click", () => {
      const S = sess(), by = v => PLAN.flatMap(g => g.items).filter(it => S.ex[wKey(it.s)] === v).map(it => it.s.n);
      const lines = [`${W.title} – ${new Date(S.t).toLocaleDateString("de-DE")}`];
      if (S.all) lines.push("Insgesamt: " + ["zu leicht", "genau richtig", "zu schwer"][S.all - 1]);
      if (by(3).length) lines.push("Zu schwer: " + by(3).join(", "));
      if (by(1).length) lines.push("Zu leicht: " + by(1).join(", "));
      if (by(2).length) lines.push("Passt: " + by(2).join(", "));
      if (S.note) lines.push("Notiz: " + S.note);
      const sg = suggestions(); if (sg.length) lines.push("Zeiten: " + sg.map(x => `${nameOf(x.k)} ${x.pl} → ${x.sug} Sek.`).join(", "));
      try { navigator.clipboard.writeText(lines.join("\n")).then(() => { $("sumCopy").textContent = "Kopiert"; }, () => {}); } catch (e) {}
    });
    $("bigStart").addEventListener("click", () => { go(0); if (!running) toggle(); });
    function markPlan() {
      const e = TL[idx];
      document.querySelectorAll("#planList li").forEach(li => {
        const i = +li.dataset.idx, cur = e.s && TL[i].s === e.s;
        li.classList.toggle("cur", !!cur);
        li.classList.toggle("past", !cur && (e.type === "done" || (i < idx && !(e.p === TL[i].p && e.r > 1))));
      });
    }
    function update() {
      const e = TL[idx];
      if (e.type !== "done") { $("num").textContent = Math.ceil(rem); $("fgc").style.strokeDashoffset = C * (1 - rem / e.dur); }
      else $("fgc").style.strokeDashoffset = 0;
      const el = before[idx] + (e.dur - rem);
      $("elapsed").textContent = fmt(el); $("remainTotal").textContent = "noch " + fmt(TOTAL - el);
      $("pbar").style.width = (el / TOTAL * 100) + "%";
    }
    function note(e, used) {
      const k = keyOf(e); if (!k) return;
      (LOG[k] = LOG[k] || []).push(Math.round(used)); LOG[k] = LOG[k].slice(-8); save(LK, LOG);
      if (used < e.dur - 2) { const S = sess(); (S.skip = S.skip || {})[k] = [Math.round(used), e.dur]; }
    }
    function go(i, auto) {
      const pe = TL[idx], used = pe.dur - rem;
      if (document.body.classList.contains("training") && i === idx + 1 && (pe.type === "work" || pe.type === "prep")) {
        if (auto) note(pe, pe.dur); else if (used >= 3) note(pe, used);
      }
      idx = Math.max(0, Math.min(TL.length - 1, i)); rem = TL[idx].dur; swDone = false; lastSec = null; render();
      const e = TL[idx];
      if (!auto) return;
      if (e.type === "work") { beep(1175, .35); say("Los"); }
      else if (e.type === "prep") { beep(660, .25); say((e.label === "Rundenpause" ? "Rundenpause. " : "") + "Als Nächstes: " + e.s.n); }
      else { beep(880, .2); beep(1175, .4, .25); say("Geschafft"); }
    }
    function frame(t) {
      if (running) {
        const dt = (t - last) / 1000; last = t; rem -= dt;
        const e = TL[idx], sec = Math.ceil(rem);
        if (sec !== lastSec) { if (sec <= 3 && sec >= 1) beep(880, .1); lastSec = sec; }
        if (e.type === "work" && e.s.sw && !swDone && e.dur - rem >= e.s.sw) {
          swDone = true; $("alert").hidden = false; beep(988, .12); beep(988, .12, .18); say("Seite wechseln");
        }
        if (rem <= 0) go(idx + 1, true); else update();
      }
      requestAnimationFrame(frame);
    }
    /* Vollbild: beim Start automatisch, Schalter in der Trainingsansicht.
       iPhone kennt kein Vollbild für Webseiten: dort hilft „Zum Home-Bildschirm“ (manifest). */
    const D = document, fsEl = () => D.fullscreenElement || D.webkitFullscreenElement;
    const fsOk = !!(D.documentElement.requestFullscreen || D.documentElement.webkitRequestFullscreen);
    function fs(on) {
      try {
        if (on && !fsEl()) { const r = D.documentElement.requestFullscreen ? D.documentElement.requestFullscreen({ navigationUI: "hide" }) : D.documentElement.webkitRequestFullscreen(); r && r.catch && r.catch(() => {}); }
        else if (!on && fsEl()) { const r = D.exitFullscreen ? D.exitFullscreen() : D.webkitExitFullscreen(); r && r.catch && r.catch(() => {}); }
      } catch (e) {}
    }
    const fsSync = () => $("tFs").setAttribute("aria-pressed", !!fsEl());
    D.addEventListener("fullscreenchange", fsSync); D.addEventListener("webkitfullscreenchange", fsSync);
    if (!fsOk) $("tFs").remove();
    function setTraining(on) {
      const was = D.body.classList.contains("training");
      D.body.classList.toggle("training", on);
      if (on && !was) { sess(); if (fsOk) fs(true); }
      if (!on) { D.body.classList.remove("showhow"); $("tHow").setAttribute("aria-pressed", "false"); fs(false); }
    }
    function toggle() {
      if (TL[idx].type === "done") go(0);
      running = !running;
      $("play").textContent = running ? "Pause" : "Weiter";
      if (running) {
        last = performance.now();
        try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {}
        lock(); setTraining(true);
                if (idx === 0 && rem === TL[0].dur) say("Als Nächstes: " + TL[0].s.n);
      } else { try { wl?.release(); wl = null; } catch (e) {} }
    }
    $("play").addEventListener("click", toggle);
    $("next").addEventListener("click", () => go(idx + 1));
    $("prev").addEventListener("click", () => { const e = TL[idx]; if (e.dur - rem > 3) go(idx); else go(idx - 1); });
    $("reset").addEventListener("click", () => { running = false; SESS = null; $("play").textContent = "Start"; setTraining(false); go(0); buildPlan(); renderTune(); markPlan(); scrollTo(0, 0); });
    tog($("tHow"), on => document.body.classList.toggle("showhow", on));
    function tog(btn, set) { btn.addEventListener("click", () => { const on = btn.getAttribute("aria-pressed") !== "true"; btn.setAttribute("aria-pressed", on); set(on); }); }
    tog($("tSound"), on => sound = on);
    tog($("tSpeech"), on => { speech = on; if (!on) try { speechSynthesis.cancel(); } catch (e) {} });
    document.addEventListener("keydown", ev => {
      if (ev.target.closest("a,input,button")) return;
      if (ev.code === "Space") { ev.preventDefault(); toggle(); }
      else if (ev.key === "ArrowRight") go(idx + 1);
      else if (ev.key === "ArrowLeft") go(idx - 1);
    });

    $("tuneApply").addEventListener("click", () => {
      suggestions().forEach(x => { ADJ[x.k] = x.sug; LOG[x.k] = []; });
      save(AK, ADJ); save(LK, LOG); location.reload();
    });
    $("tuneReset").addEventListener("click", () => { save(AK, {}); save(LK, {}); location.reload(); });
    $("tuneCopy").addEventListener("click", () => {
      const txt = W.title + " – angepasste Zeiten:\n" + [...Object.entries(ADJ).map(([k, v]) => `${nameOf(k)}: ${v} Sek.`),
        ...suggestions().map(x => `${nameOf(x.k)}: Vorschlag ${x.sug} Sek. statt ${x.pl}`)].join("\n");
      try { navigator.clipboard.writeText(txt).then(() => { $("tuneCopy").textContent = "Kopiert"; }); } catch (e) {}
    });
    if (fsOk) $("tFs").addEventListener("click", () => fs(!fsEl()));
    renderTune();
    $("mFig").setAttribute("aria-pressed", mode === "fig"); $("mVid").setAttribute("aria-pressed", mode === "vid");
    if (mode === "vid") loadYT();
    render(); requestAnimationFrame(frame);
  }
})();
