// Suaviza a roda do rato; o toque continua nativo e movimento reduzido desativa a interpolação.
if (window.Lenis) {
  const lenis = new Lenis({
    lerp: 0.085,
    wheelMultiplier: 0.72,
    anchors: true,
    prevent: (node) => Boolean(node.closest?.("[data-lenis-prevent]")),
  });

  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const raf = (time) => {
      lenis.raf(time);
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  }
}
