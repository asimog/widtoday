import gsap from "gsap";

/** People and things rise into place, then breathe a little. GSAP moves only the layers made to move. */
export function riseIn(scene: HTMLElement) {
  const moving = scene.querySelectorAll("[data-moves]");
  if (!moving.length) return;
  const context = gsap.context(() => {
    gsap
      .timeline()
      .from(moving, { y: 26, autoAlpha: 0, duration: 0.7, ease: "back.out(1.5)", stagger: 0.14, delay: 0.15 })
      .to(moving, { y: -5, duration: 2, ease: "sine.inOut", yoyo: true, repeat: 5, stagger: 0.3 });
  }, scene);
  return () => context.revert();
}
