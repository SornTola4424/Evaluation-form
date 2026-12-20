"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "@/app/providers";

// Core to rim: warm centre, blue arms, violet edge
const DARK = ["255,226,178", "147,197,253", "96,130,250", "167,139,250"];
// The same order in ink, for a white sky
const LIGHT = ["217,130,12", "14,116,206", "63,81,217", "124,58,237"];
const ARMS = 3;
const REACH = 170; // how far, in pixels, the pointer pulls stars
const LINKS = 16; // how many stars it ties itself to

interface Star {
  radius: number;
  angle: number;
  height: number;
  size: number;
  dust: boolean; // part of the coloured haze behind the stars
  color: number;
  // how far the pointer has pulled the star from its orbit
  dx: number;
  dy: number;
}

function makeStars(count: number): Star[] {
  const spread = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  return Array.from({ length: count }, (_, i) => {
    const background = i % 8 === 0;
    const dust = !background && i % 25 === 0;
    const radius = background ? 0.3 + Math.random() * 1.5 : dust ? 0.25 + Math.random() * 0.75 : 0.02 + Math.pow(Math.random(), 1.4) * 1.05;
    const arm = ((i % ARMS) / ARMS) * Math.PI * 2;
    return {
      radius,
      angle: background ? Math.random() * Math.PI * 2 : arm + radius * 4.6 + spread() * (dust ? 0.25 : 0.42),
      height: background ? spread() * 0.9 : spread() * 0.16 * Math.exp(-radius * 1.6),
      size: dust ? 16 + Math.random() * 16 : 0.55 + Math.pow(Math.random(), 4) * 2,
      dust,
      color: Math.min(DARK.length - 1, Math.floor(radius * 3 + Math.random() * 0.8)),
      dx: 0,
      dy: 0,
    };
  });
}

/** A soft round glow, drawn once per colour and then stamped for every star. */
function makeGlow(color: string, soft = false, centre = "255,255,255") {
  const glow = document.createElement("canvas");
  glow.width = glow.height = 32;
  const g = glow.getContext("2d")!;
  const fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  if (!soft) fade.addColorStop(0, `rgba(${centre},1)`);
  fade.addColorStop(soft ? 0 : 0.2, `rgba(${color},0.9)`);
  fade.addColorStop(0.5, `rgba(${color},${soft ? 0.35 : 0.2})`);
  fade.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 32, 32);
  return glow;
}

/**
 * A turning 3D galaxy that leans towards the pointer and reaches out to it. Fills its parent.
 * Light stars on a dark sky, or ink on a white one, following the theme.
 * `aside` puts its core right of the middle on wide screens, beside left-aligned text.
 */
export function Galaxy({ aside = false }: { aside?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const dark = theme === "dark";
  // Kept across a theme change, so only the colours change and the stars stay where they are
  const sky = useRef<{ stars: Star[]; time: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.innerWidth < 640 || canvas.clientHeight < 400;
    sky.current ??= { stars: makeStars(small ? 1100 : 2800), time: 20 };
    const { stars } = sky.current;
    const colors = dark ? DARK : LIGHT;
    const glows = colors.map((color) => makeGlow(color, false, dark ? undefined : color));
    const haze = colors.map((color) => makeGlow(color, true));
    const blend = dark ? "lighter" : "source-over";
    const pointer = { x: 0, y: 0, inside: false, power: 0 };
    const lean = { x: 0, y: 0 };
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let visible = true;

    const draw = (dt: number) => {
      const time = (sky.current!.time += dt);
      const ease = 1 - Math.exp(-dt * 5);
      pointer.power += ((pointer.inside ? 1 : 0) - pointer.power) * ease;
      lean.x += ((pointer.inside ? pointer.x / width - 0.5 : 0) - lean.x) * ease * 0.5;
      lean.y += ((pointer.inside ? pointer.y / height - 0.5 : 0) - lean.y) * ease * 0.5;

      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = blend;

      const scale = Math.max(width * 0.52, height * 0.6);
      const centerX = width * (aside && (width >= 1024 || width > height * 2) ? 0.7 : 0.5);
      const centerY = height / 2;

      const tilt = 0.62 - lean.y * 0.6;
      const roll = -0.22 + lean.x * 0.5;
      const [sinT, cosT, sinR, cosR] = [Math.sin(tilt), Math.cos(tilt), Math.sin(roll), Math.cos(roll)];
      const near: { x: number; y: number; distance: number }[] = [];

      const core = scale * 0.5;
      ctx.globalAlpha = (aside ? 0.6 : 0.32) * (dark ? 1 : 0.5);
      ctx.drawImage(haze[0], centerX - core / 2, centerY - core * 0.35, core, core * 0.7);

      for (const star of stars) {
        // Inner stars circle faster, as in a real galaxy
        const angle = star.angle + (time * 0.03) / (star.radius + 0.35);
        const px = Math.cos(angle) * star.radius;
        const pz = Math.sin(angle) * star.radius;
        const y = star.height * cosT - pz * sinT;
        const depth = star.height * sinT + pz * cosT;
        const zoom = 2.2 / (2.2 + depth);
        if (zoom <= 0 || zoom > 6) continue;
        const homeX = centerX + (px * cosR - y * sinR) * scale * zoom;
        const homeY = centerY + (px * sinR + y * cosR) * scale * zoom;

        const toX = pointer.x - homeX;
        const toY = pointer.y - homeY;
        const distance = Math.hypot(toX, toY);
        const pull = distance < REACH ? (1 - distance / REACH) ** 2 * 0.65 * pointer.power : 0;
        star.dx += (toX * pull - star.dx) * ease;
        star.dy += (toY * pull - star.dy) * ease;

        const x = homeX + star.dx;
        const sy = homeY + star.dy;
        if (x < -100 || x > width + 100 || sy < -100 || sy > height + 100) continue;
        if (!star.dust && distance < REACH && star.size > 0.6) near.push({ x, y: sy, distance });

        const size = star.size * zoom * zoom * (5 + pull * 8);
        ctx.globalAlpha = star.dust ? 0.11 + pull * 0.1 : Math.min(1, 0.35 + zoom * 0.45 + pull);
        ctx.drawImage((star.dust ? haze : glows)[star.color], x - size / 2, sy - size / 2, size, size);
      }

      if (pointer.power > 0.01) {
        near.sort((a, b) => a.distance - b.distance);
        // Every few stars rather than the closest ones, so the lines fan out
        const step = Math.max(1, Math.floor(near.length / LINKS));
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = dark ? "rgb(186,220,255)" : "rgb(63,81,217)";
        for (let i = 0; i < near.length; i += step) {
          ctx.globalAlpha = Math.sqrt(1 - near[i].distance / REACH) * 0.75 * pointer.power;
          ctx.beginPath();
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(near[i].x, near[i].y);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.9 * pointer.power;
        ctx.drawImage(glows[1], pointer.x - 28, pointer.y - 28, 56, 56);
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      draw(Math.min(0.05, (now - last) / 1000));
      last = now;
      frame = requestAnimationFrame(loop);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      if (still.matches) {
        pointer.inside = false;
        draw(0);
      } else if (visible) {
        last = performance.now();
        frame = requestAnimationFrame(loop);
      }
    };

    const resized = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      restart();
    });
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });

    // On the window, because the text above the canvas would otherwise swallow the pointer
    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
      pointer.inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= box.width && pointer.y <= box.height;
    };
    const leave = () => {
      pointer.inside = false;
    };
    const lift = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") leave();
    };

    resized.observe(canvas);
    seen.observe(canvas);
    still.addEventListener("change", restart);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      seen.disconnect();
      still.removeEventListener("change", restart);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [aside, dark]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full pointer-events-none" />;
}
