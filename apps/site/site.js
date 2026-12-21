// Página inicial da Emma: movimentos como os do site de referência, todos opcionais (o conteúdo é visível sem eles).
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// 1. Texto a correr por curvas (hero e fecho), desenhado num canvas letra a letra:
// assim os ícones têm sempre o seu próprio espaço e nunca ficam por cima das palavras.
const ICONS = {
  phone: "M8 3h8v18H8zM11 18h2",
  desk: "M6.500 4h3l1.500 4-2 1.500a10 10 0 0 0 5.500 5.500L16 13l4 1.500v3A1.500 1.500 0 0 1 18.500 19 15 15 0 0 1 5 5.500 1.500 1.500 0 0 1 6.500 4z",
  moon: "M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500z",
  note: "M5 5h14v10H9l-4 4z",
};
const SPEED = 52; // px por segundo
const clamp = (v) => Math.max(0, Math.min(1, v));

/** Curva de Bézier com uma tabela por comprimento: posição e inclinação a cada píxel. */
function curve(p) {
  const at = (t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };
  const pts = [at(0)], lens = [0];
  for (let i = 1; i <= 400; i++) { pts.push(at(i / 400)); lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); }
  const length = lens[400];
  let k = 1;
  return {
    p, length,
    point(d) {
      if (lens[k - 1] > d) k = 1;
      while (k < 400 && lens[k] < d) k++;
      const a = pts[k - 1], b = pts[k], f = (d - lens[k - 1]) / (lens[k] - lens[k - 1] || 1);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])];
    },
  };
}

function setup(canvas) {
  const ctx = canvas.getContext("2d");
  const hero = canvas.classList.contains("flow-canvas");
  const lanes = JSON.parse(canvas.dataset.lanes || "[]");
  const phases = lanes.map((_, i) => i * 137);
  let outPhase = 0, scene = null;

  function build() {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const small = w < 760, size = hero ? (small ? 12 : 15) : (small ? 12 : 14);
    const font = `500 ${size}px "Schibsted Grotesk", sans-serif`;
    ctx.font = font;
    const glyphs = (text) => [...text].map((c) => ({ c, w: ctx.measureText(c).width }));
    const track = (items) => ({ items, width: items.reduce((n, g) => n + g.w, 0) || 1 });
    scene = { w, h, dpr, small, font, streams: [], out: track(glyphs(canvas.dataset.out)) };
    if (!hero) {
      scene.outCurve = curve([[-20, h * 0.78], [w * 0.3, h * 0.9], [w * 0.55, h * 0.12], [w + 20, h * 0.42]]);
      return;
    }
    const cx = w / 2, cy = h - 150, radius = small ? 30 : 38, start = small ? 20 : 48, step = small ? 74 : 92, icon = small ? 15 : 18;
    const used = small ? lanes.slice(0, 3) : lanes;
    scene.icon = icon;
    scene.streams = used.map(([kind, label, messages], i) => {
      const y = cy - (step * (used.length - 1)) / 2 + i * step - (small ? 30 : 10);
      const x = small ? -10 : start, end = cx - radius;
      const items = messages.flatMap((m) => [{ icon: kind, w: icon + 10 }, ...glyphs(m + "        ")]);
      return { label, y, x: start, path: new Path2D(ICONS[kind]), curve: curve([[x, y], [x + (end - x) * 0.55, y], [x + (end - x) * 0.62, cy], [end, cy]]), ...track(items) };
    });
    const from = cx + radius, span = w + 40 - from, rise = Math.min(52, span * 0.085);
    scene.outCurve = curve([[from, cy], [from + span * 0.45, cy], [from + span * 0.6, cy - rise * 0.45], [w + 40, cy - rise]]);
  }

  const stroke = ([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(...a); ctx.bezierCurveTo(...b, ...c, ...d); ctx.stroke(); };
  const place = (curveAt, d) => { const [x, y, angle] = curveAt.point(d); ctx.save(); ctx.translate(x, y); ctx.rotate(angle); };

  function draw(dt) {
    if (!scene) return;
    const { w, h, small, font, streams, out, outCurve, icon } = scene;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (hero) {
      ctx.strokeStyle = "rgba(215,227,216,.24)"; ctx.lineWidth = 1.2;
      streams.forEach((s) => stroke(s.curve.p));
      if (!small) {
        ctx.font = '500 12px "Schibsted Grotesk", sans-serif'; ctx.textAlign = "left";
        for (const s of streams) {
          ctx.fillStyle = "#b0c3b4"; ctx.fillText(s.label, s.x, s.y - 16);
          ctx.fillStyle = "rgba(215,227,216,.6)"; ctx.beginPath(); ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.strokeStyle = "#b4c7b5"; ctx.lineWidth = 2; stroke(outCurve.p);
    }
    ctx.font = font; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    // entradas: as letras correm em direção à Emma e apagam-se antes de chegar
    streams.forEach((s, i) => {
      phases[i] = (phases[i] + SPEED * (small ? 0.8 : 1) * dt) % s.width;
      const length = s.curve.length;
      for (let base = phases[i] - s.width; base < length; base += s.width) {
        let pos = base;
        for (const g of s.items) {
          const mid = pos + g.w / 2;
          pos += g.w;
          if (mid < 0 || mid > length || g.c === " ") continue;
          const alpha = small ? clamp((length - mid - 14) / 50) * clamp(mid / 24) : clamp((length - mid - 60) / 180) * clamp(mid / 60);
          if (alpha <= 0) continue;
          place(s.curve, mid);
          ctx.globalAlpha = 0.9 * alpha;
          if (g.icon) {
            ctx.beginPath(); ctx.roundRect(-icon / 2, -icon / 2, icon, icon, 5);
            ctx.globalAlpha = 0.12 * alpha; ctx.fillStyle = "#b4c7b5"; ctx.fill();
            ctx.globalAlpha = 0.45 * alpha; ctx.strokeStyle = "#b4c7b5"; ctx.lineWidth = 1; ctx.stroke();
            ctx.globalAlpha = 0.9 * alpha;
            const k = (icon * 0.66) / 24;
            ctx.transform(k, 0, 0, k, -12 * k, -12 * k);
            ctx.strokeStyle = "#d7e3d8"; ctx.lineWidth = 2.2; ctx.stroke(s.path);
          } else { ctx.fillStyle = "#c3d1c6"; ctx.fillText(g.c, 0, small ? 4 : 5); }
          ctx.restore();
          ctx.globalAlpha = 1;
        }
      }
    });
    // saída: pedidos já tratados, por cima da linha
    outPhase = (outPhase + SPEED * (small ? 0.8 : 1) * dt) % out.width;
    const length = outCurve.length;
    for (let base = outPhase - out.width; base < length; base += out.width) {
      let pos = base;
      for (const g of out.items) {
        const mid = pos + g.w / 2;
        pos += g.w;
        if (mid < 0 || mid > length || g.c === " ") continue;
        place(outCurve, mid);
        ctx.globalAlpha = hero ? 1 : 0.75 * clamp(mid / 140) * clamp((length - mid) / 140);
        ctx.fillStyle = "#e6ede7";
        ctx.fillText(g.c, 0, hero ? (small ? -10 : -12) : 0);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  let visible = true, last = performance.now();
  const rebuild = () => { build(); draw(0); };
  rebuild();
  addEventListener("resize", rebuild);
  document.fonts.addEventListener?.("loadingdone", rebuild);
  if (still) return;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible) draw(dt);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
// mede só depois de a letra carregar
Promise.all([document.fonts.load('500 15px "Schibsted Grotesk"'), document.fonts.ready]).catch(() => {}).then(() => {
  document.querySelectorAll("canvas[data-out]").forEach(setup);
});

// 2. A frase do «porquê» acende-se à medida que se lê.
const statement = document.querySelector("[data-reveal]");
if (statement && !still) {
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) frag.append(part);
          else { const s = document.createElement("span"); s.className = "w"; s.textContent = part; frag.append(s); }
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && !child.classList.contains("ico")) walk(child);
    }
  };
  walk(statement);
  statement.classList.add("js");
  const words = [...statement.querySelectorAll(".w")];
  const light = () => {
    const r = statement.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
    const n = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle("lit", i < n));
  };
  addEventListener("scroll", light, { passive: true });
  light();
}

// 3. «Como funciona»: o passo ativo segue o scroll e a chamada avança com ele.
const stage = document.querySelector(".how-stage");
const call = document.querySelector(".call");
const steps = [...document.querySelectorAll(".step")];
if (stage && call && steps.length) {
  const wide = matchMedia("(min-width: 1001px)");
  const update = () => {
    if (!wide.matches) { call.dataset.active = "2"; return; }
    const r = stage.getBoundingClientRect();
    const p = Math.min(0.999, Math.max(0, -r.top / (r.height - innerHeight * 0.75)));
    const active = Math.floor(p * steps.length);
    call.dataset.active = String(active);
    steps.forEach((s, i) => {
      s.classList.toggle("on", i === active);
      s.style.setProperty("--p", i === active ? (p * steps.length - active).toFixed(3) : "0");
    });
  };
  addEventListener("scroll", update, { passive: true });
  wide.addEventListener("change", update);
  update();
}

// 4. Ao entrar no ecrã: etiquetas descodificam-se, números contam, barras crescem, cartões chegam.
if (!still) {
  document.documentElement.classList.add("js-on");
  const BIN = "01";
  const scramble = (el) => {
    const final = el.textContent;
    let frame = 0;
    const total = 14;
    const run = () => {
      frame++;
      el.textContent = [...final].map((c, i) => (c === " " || i < (frame / total) * final.length ? c : BIN[(Math.random() * 2) | 0])).join("");
      if (frame < total) setTimeout(run, 45); else el.textContent = final;
    };
    run();
  };
  const count = (el) => {
    const to = Number(el.textContent);
    if (!Number.isFinite(to) || to === 0) return;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 1200);
      el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = "0";
    requestAnimationFrame(step);
  };
  // gráficos de barras: alturas fixas, mais altas à direita, as últimas destacadas
  document.querySelectorAll(".stats .bars").forEach((b, k) => {
    b.classList.add("drawn");
    for (let i = 0; i < 26; i++) {
      const h = 30 + ((i * 37 + k * 11) % 50) + (i > 20 ? 25 : 0);
      const bar = document.createElement("i");
      bar.style.setProperty("--h", String(Math.min(100, h)));
      bar.style.transitionDelay = `${i * 25}ms`;
      if (i > 20 + (k % 3)) bar.classList.add("hi");
      b.append(bar);
    }
  });
  document.querySelectorAll(".card").forEach((c, i) => c.style.setProperty("--i", String(i % 5)));
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      e.target.classList.add("in");
      if (e.target.matches(".kicker")) { const t = e.target.lastChild; const span = document.createElement("b"); span.className = "kt"; span.textContent = t.textContent; t.replaceWith(span); scramble(span); }
      if (e.target.matches(".step-n")) scramble(e.target);
      e.target.querySelectorAll(".kpis b, .stats dt b").forEach(count);
    }
  }, { threshold: 0.3 });
  document.querySelectorAll(".kicker, .step-n, .app, .stats").forEach((el) => seen.observe(el));

  // o selo do hero vai mostrando o que a Emma fez
  const chip = document.querySelector("[data-cycle]");
  if (chip) {
    const items = chip.dataset.cycle.split("|");
    let k = 0;
    setInterval(() => {
      chip.classList.add("out");
      setTimeout(() => { chip.textContent = items[(k = (k + 1) % items.length)]; chip.classList.remove("out"); }, 300);
    }, 2600);
  }
}

// voltar ao topo
const toTop = document.querySelector(".to-top");
if (toTop) {
  const show = () => toTop.classList.toggle("show", scrollY > innerHeight * 0.9);
  addEventListener("scroll", show, { passive: true });
  show();
}

// os três factos do hero aparecem um de cada vez
const facts = document.querySelector(".facts-inline");
if (facts && !still) {
  const items = [...facts.children];
  let k = 0;
  facts.classList.add("cycle");
  items[0].classList.add("on");
  setInterval(() => {
    items[k].classList.remove("on");
    k = (k + 1) % items.length;
    items[k].classList.add("on");
  }, 2600);
}

// a manchete passa uma frase de cada vez (sem script ou com movimento reduzido ficam as duas)
const headline = document.querySelector(".hero h1");
if (headline && !still) {
  const lines = headline.innerHTML.split(/<br\s*\/?>/);
  if (lines.length > 1) {
    headline.innerHTML = lines.map((line) => `<span>${line.trim()} </span>`).join("");
    headline.classList.add("cycle");
    const items = [...headline.children];
    let k = 0;
    items[0].classList.add("on");
    setInterval(() => {
      items[k].classList.replace("on", "off");
      const previous = items[k];
      setTimeout(() => previous.classList.remove("off"), 600);
      k = (k + 1) % items.length;
      items[k].classList.add("on");
    }, 3400);
  }
}
