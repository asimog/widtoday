import type { Panel, Shape, Vec } from "@/shared/lab/types";

/** Draws what the simulator worked out. It only looks: nothing here changes a world. */
const pictures = new Map<string, HTMLImageElement>();
function picture(name: string) {
  const key = name.trim();
  if (!pictures.has(key)) {
    const image = new Image();
    image.src = `/art/${encodeURIComponent(key)}`;
    pictures.set(key, image);
  }
  const found = pictures.get(key)!;
  return found.complete && found.naturalWidth ? found : null;
}
const stars = Array.from({ length: 90 }, (_, at) => {
  const some = (by: number) => Math.abs((Math.sin(at * by + 4.1) * 43758.5) % 1);
  return [some(12.9), some(78.2), 0.4 + some(37.7) * 1.1] as const;
});
const BACK = { plain: "#f6f4ff", dark: "#14122e", space: "#0b0a1f" };
/** In the dark look a plain experiment is drawn on the night background too. */
const night = () => typeof document !== "undefined" && document.documentElement.dataset.theme !== "light";

/** How tall a panel is for its width. Never so tall that its sliders leave a phone's screen. */
export const shapeOfPanel = ({ from, to }: Panel) => Math.min(1.08, Math.max(0.55, (to[1] - from[1]) / (to[0] - from[0])));

export type View = { from: Vec; to: Vec };
/** Follows what moves without jumping. It opens up at once and closes in slowly. */
export function follow(now: View | null, { from, to }: Panel): View {
  if (!now) return { from, to };
  const ease = (a: number, b: number, opening: boolean) => a + (b - a) * (opening ? 0.35 : 0.02);
  return {
    from: [ease(now.from[0], from[0], from[0] < now.from[0]), ease(now.from[1], from[1], from[1] < now.from[1])],
    to: [ease(now.to[0], to[0], to[0] > now.to[0]), ease(now.to[1], to[1], to[1] > now.to[1])],
  };
}

export function paint(canvas: HTMLCanvasElement, panel: Panel, view: View): (at: Vec) => Vec {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const [wide, high] = [canvas.clientWidth, canvas.clientHeight];
  if (canvas.width !== Math.round(wide * ratio) || canvas.height !== Math.round(high * ratio)) {
    canvas.width = Math.round(wide * ratio);
    canvas.height = Math.round(high * ratio);
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const scale = Math.min(wide / (view.to[0] - view.from[0]), high / (view.to[1] - view.from[1]));
  const middle: Vec = [(view.from[0] + view.to[0]) / 2, (view.from[1] + view.to[1]) / 2];
  // Things stand on the ground at the bottom. Everything else sits in the middle.
  const low = panel.back === "air" ? high + view.from[1] * scale : high / 2 + middle[1] * scale;
  const px = ([x, y]: Vec): Vec => [wide / 2 + (x - middle[0]) * scale, low - y * scale];

  if (panel.back === "air") {
    const sky = ctx.createLinearGradient(0, 0, 0, high);
    sky.addColorStop(0, "#bfe3f5");
    sky.addColorStop(1, "#f1f8fb");
    ctx.fillStyle = sky;
  } else ctx.fillStyle = panel.back === "plain" && night() ? BACK.dark : BACK[panel.back];
  ctx.fillRect(0, 0, wide, high);
  if (panel.back === "space") for (const [x, y, r] of stars) {
    ctx.fillStyle = `rgb(255 250 225 / ${30 + r * 25}%)`;
    ctx.fillRect(x * wide, y * high, r, r);
  }
  for (const shape of panel.shapes) if (shape.s !== "word") draw(ctx, shape, px, scale);
  names(ctx, panel.shapes.filter((each) => each.s === "word"), px, (panel.back === "plain" && !night()) || panel.back === "air");
  return px;
}

/** Words come last and keep out of each other's way, so every one can be read. */
function names(ctx: CanvasRenderingContext2D, words: Extract<Shape, { s: "word" }>[], px: (at: Vec) => Vec, light: boolean) {
  const taken: [number, number, number, number][] = [];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = light ? "rgb(255 255 255 / 80%)" : "rgb(11 10 31 / 75%)";
  for (const each of words) {
    const high = each.size ?? 13;
    ctx.font = `600 ${high}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const [x, y] = px(each.at);
    const half = ctx.measureText(each.text).width / 2 + 2;
    const free = (by: number) => taken.every(([a, b, c, d]) => x + half < a || x - half > c || y + by + high / 2 < b || y + by - high / 2 > d);
    const by = [0, high + 3, -high - 3, 2 * high + 6, -2 * high - 6].find(free) ?? 0;
    taken.push([x - half, y + by - high / 2, x + half, y + by + high / 2]);
    if (!light || !each.colour) ctx.strokeText(each.text, x, y + by);
    ctx.fillStyle = each.colour ?? (light ? "#14124a" : "#f1efff");
    ctx.fillText(each.text, x, y + by);
  }
}

function path(ctx: CanvasRenderingContext2D, points: Vec[], px: (at: Vec) => Vec) {
  ctx.beginPath();
  points.forEach((each, at) => (at ? ctx.lineTo(...px(each)) : ctx.moveTo(...px(each))));
}

function draw(ctx: CanvasRenderingContext2D, shape: Shape, px: (at: Vec) => Vec, scale: number) {
  switch (shape.s) {
    case "ball": {
      const [x, y] = px(shape.at);
      const r = Math.max(shape.r * scale, 3);
      if (shape.glow) {
        const soft = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.6);
        soft.addColorStop(0, shape.colour);
        soft.addColorStop(1, "rgb(255 210 80 / 0%)");
        ctx.fillStyle = soft;
        ctx.beginPath();
        ctx.arc(x, y, r * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = shape.colour;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (r > 5 && !shape.glow) {
        const light = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
        light.addColorStop(0, "rgb(255 255 255 / 45%)");
        light.addColorStop(0.6, "rgb(255 255 255 / 0%)");
        light.addColorStop(1, "rgb(0 0 20 / 28%)");
        ctx.fillStyle = light;
        ctx.fill();
      }
      return;
    }
    case "pic": {
      const image = picture(shape.emoji);
      const [x, y] = px(shape.at);
      // Small things are drawn large enough to see. How they move isn't changed by it.
      const grown = Math.max(1, 26 / Math.max(shape.size[0] * scale, shape.size[1] * scale, 1));
      const [w, h] = [shape.size[0] * scale * grown, shape.size[1] * scale * grown];
      if (!image) {
        ctx.fillStyle = "rgb(109 77 242 / 35%)";
        ctx.beginPath();
        ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
        return void ctx.fill();
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-(shape.turn ?? 0));
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      return void ctx.restore();
    }
    case "box": {
      const [x, y] = px(shape.at);
      const [w, h] = [shape.size[0] * scale, shape.size[1] * scale];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-(shape.turn ?? 0));
      ctx.fillStyle = shape.colour;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, shape.round ? Math.min(14, Math.abs(w) / 5, Math.abs(h) / 5) : 0);
      ctx.fill();
      return void ctx.restore();
    }
    case "line": {
      if (shape.points.length < 2) return;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.lineWidth = shape.wide ?? 2;
      ctx.strokeStyle = shape.colour;
      ctx.setLineDash(shape.dash ? [3, 7] : []);
      if (!shape.fade) {
        path(ctx, shape.points, px);
        ctx.stroke();
        return void ctx.setLineDash([]);
      }
      // Older parts of a trail are fainter. Drawn in a few pieces, which looks the same as many.
      const pieces = 8;
      const each = Math.ceil(shape.points.length / pieces);
      for (let at = 0; at < pieces; at++) {
        const some = shape.points.slice(at * each, (at + 1) * each + 1);
        if (some.length < 2) continue;
        ctx.globalAlpha = 0.12 + (0.68 * (at + 1)) / pieces;
        path(ctx, some, px);
        ctx.stroke();
      }
      return void (ctx.globalAlpha = 1);
    }
    case "area":
      path(ctx, shape.points, px);
      ctx.closePath();
      ctx.fillStyle = shape.colour;
      return void ctx.fill();
    case "arrow": {
      const [a, b] = [px(shape.from), px([shape.from[0] + shape.by[0], shape.from[1] + shape.by[1]])];
      const way = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.strokeStyle = ctx.fillStyle = shape.colour;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
      ctx.beginPath();
      for (const turn of [0, 2.5, -2.5]) ctx.lineTo(b[0] + Math.cos(way + turn) * 11, b[1] + Math.sin(way + turn) * 11);
      return void ctx.fill();
    }
    case "wheel": {
      const [x, y] = px(shape.at);
      const r = shape.r * scale;
      const tooth = Math.min((Math.PI * r) / shape.teeth / 1.3, r * 0.22);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-shape.turn);
      ctx.fillStyle = shape.colour;
      ctx.beginPath();
      for (let at = 0; at < shape.teeth; at++) {
        const step = (Math.PI * 2) / shape.teeth;
        for (const [part, out] of [[-0.3, -1], [-0.16, 1], [0.16, 1], [0.3, -1]] as const) ctx.lineTo(Math.cos((at + part) * step) * (r + (out * tooth) / 2), Math.sin((at + part) * step) * (r + (out * tooth) / 2));
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgb(255 255 255 / 82%)";
      for (let at = 0; at < 5; at++) {
        ctx.beginPath();
        ctx.arc(Math.cos((at / 5) * Math.PI * 2) * r * 0.55, Math.sin((at / 5) * Math.PI * 2) * r * 0.55, r * 0.17, 0, Math.PI * 2);
        ctx.fill();
      }
      // One mark, so it can be seen how fast it goes.
      ctx.fillStyle = "#14124a";
      ctx.beginPath();
      ctx.arc(0, -r * 0.83, Math.max(r * 0.06, 2), 0, Math.PI * 2);
      ctx.arc(0, 0, Math.max(r * 0.12, 3), 0, Math.PI * 2);
      ctx.fill();
      return void ctx.restore();
    }
    case "dots":
      ctx.fillStyle = shape.colour;
      ctx.beginPath();
      for (const each of shape.points) {
        const [x, y] = px(each);
        const r = Math.max(shape.r * scale, 2);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      return void ctx.fill();
    case "field": {
      const { across, down, values } = shape;
      const small = new OffscreenCanvas(across, down);
      const paintOn = small.getContext("2d")!;
      const dots = paintOn.createImageData(across, down);
      for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) {
        const high = Math.max(-1, Math.min(1, values[row * across + column]! * 1.5));
        const to = ((down - 1 - row) * across + column) * 4;
        const up = Math.max(0, high);
        const under = Math.max(0, -high);
        dots.data[to] = 38 + up * 190 - under * 26;
        dots.data[to + 1] = 110 + up * 140 - under * 70;
        dots.data[to + 2] = 178 + up * 76 - under * 80;
        dots.data[to + 3] = 255;
      }
      paintOn.putImageData(dots, 0, 0);
      const [a, b] = [px([shape.from[0], shape.to[1]]), px([shape.to[0], shape.from[1]])];
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(small, a[0], a[1], b[0] - a[0], b[1] - a[1]);
    }
  }
}
