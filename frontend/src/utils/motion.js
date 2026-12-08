import gsap from "gsap";

// Every animation goes through here so users who ask their OS for reduced motion get none.
export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Little "pressed" bounce for a button or cell.
export function pop(el) {
  if (!el || reducedMotion()) return;
  gsap.fromTo(el, { scale: 0.86 }, { scale: 1, duration: 0.4, ease: "back.out(3)", overwrite: "auto", clearProps: "transform" });
}

// Quick horizontal shake, for errors.
export function shake(el) {
  if (!el || reducedMotion()) return;
  gsap.fromTo(el, { x: -8 }, { x: 0, duration: 0.5, ease: "elastic.out(1, 0.35)", clearProps: "transform" });
}

// Fade/slide elements in one after another. Returns a cleanup function (for useEffect / gsap.context).
export function reveal(targets, { y = 12, stagger = 0.06, duration = 0.45, delay = 0 } = {}) {
  if (reducedMotion()) return;
  gsap.from(targets, { opacity: 0, y, duration, delay, stagger, ease: "power2.out", clearProps: "opacity,transform" });
}

export { gsap };
