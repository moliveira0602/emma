// Movimento adicional com GSAP (ligado ao scroll) e Motion (molas e gestos).
// Tudo é opcional: sem as bibliotecas, ou com «movimento reduzido», a página fica completa e parada.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const wide = matchMedia("(min-width: 1001px)").matches;

  if (window.gsap && window.ScrollTrigger) {
    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);
    const ease = "power3.out";

    // entrada do hero
    gsap.from(".hero-copy > *", { y: 22, autoAlpha: 0, duration: 0.8, ease, stagger: 0.08, clearProps: "opacity,visibility,transform,filter" });

    /** cada grupo entra uma vez, quando chega ao ecrã */
    const rise = (targets, trigger, vars = {}) => {
      const els = gsap.utils.toArray(targets);
      if (els.length) gsap.from(els, { y: 34, autoAlpha: 0, duration: 0.8, ease, stagger: 0.1, clearProps: "opacity,visibility,transform,filter",
        scrollTrigger: { trigger: trigger || els[0], start: "top 85%", once: true }, ...vars });
    };
    document.querySelectorAll(".center-head, .split-head, .receipt-copy, .faq-side").forEach((head) =>
      rise(head.querySelectorAll("h2, p:not(.kicker)"), head, { filter: "blur(6px)", y: 24 }));
    rise(".feat-top > .feat", ".feat-top");
    document.querySelectorAll(".feat-row").forEach((row) => rise(row.children, row));
    rise(".who-row", ".who-list", { y: 48, stagger: 0.14 });
    rise(".plan", ".plans", { y: 60, stagger: 0.12 });
    rise(".faq-list details", ".faq-list", { y: 16, stagger: 0.05 });
    rise(".receipt", ".receipt-sec", { x: 40, y: 0, rotate: 2, duration: 1 });
    // o selo é «carimbado» quando o resumo chega
    gsap.from(".seal", { scale: 1.9, rotate: 14, autoAlpha: 0, duration: 0.55, ease: "back.out(2)", delay: 0.55, scrollTrigger: { trigger: ".receipt", start: "top 75%", once: true } });
    rise(".node:not(.core)", ".hub-map", { scale: 0.5, y: 0, duration: 0.6, ease: "back.out(1.8)", stagger: 0.04 });

    // o painel chega inclinado e endireita-se com o scroll, como na referência
    if (wide) gsap.fromTo(".app", { rotateX: 16, scale: 0.95, transformPerspective: 1400, transformOrigin: "50% 0%" },
      { rotateX: 0, scale: 1, ease: "none", scrollTrigger: { trigger: ".app", start: "top 95%", end: "top 30%", scrub: 0.6 } });

    // profundidade: as fotografias deslocam-se um pouco mais devagar que a página
    if (wide) gsap.fromTo(".call-photo", { yPercent: -3 }, { yPercent: 3, ease: "none", scrollTrigger: { trigger: ".how-stage", start: "top bottom", end: "bottom top", scrub: true } });
    document.querySelectorAll(".start, .final-box").forEach((el) =>
      gsap.fromTo(el, { backgroundPosition: "50% 0%, 50% 20%" }, { backgroundPosition: "50% 0%, 50% 80%", ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } }));

    // as alturas mudam quando as letras e as fotografias chegam
    addEventListener("load", () => ScrollTrigger.refresh());
  }

  if (window.Motion) {
    const { animate, hover } = window.Motion;
    const spring = { type: "spring", stiffness: 320, damping: 24 };
    // cartões levantam-se com o rato
    if (matchMedia("(hover: hover)").matches) {
      hover(".feat, .plan, .who-row", (el) => {
        animate(el, { y: -5 }, spring);
        return () => animate(el, { y: 0 }, spring);
      });
      hover(".node:not(.core) svg", (el) => {
        animate(el, { scale: 1.18, rotate: -6 }, spring);
        return () => animate(el, { scale: 1, rotate: 0 }, spring);
      });
    }
    // as respostas abrem com suavidade
    document.querySelectorAll(".faq-list details").forEach((d) => d.addEventListener("toggle", () => {
      const answer = d.querySelector("p");
      if (d.open && answer) animate(answer, { opacity: [0, 1], y: [-8, 0] }, { duration: 0.35, ease: "easeOut" });
    }));
  }
})();
