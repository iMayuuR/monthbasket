import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Draws the picture of every item in the price book, as small SVG files in assets/art.
 * Most vegetables, fruit and everyday things come from Fluent Emoji Flat (Microsoft, MIT licence).
 * Indian groceries have no emoji, so they are drawn here in the same flat style, on a 32 x 32 grid.
 *
 *   node tool/art.mjs <folder of @iconify-json/fluent-emoji-flat>
 */

const SPOTS = [[16, 7.1, 10], [12.5, 8, -30], [19.5, 8.1, 40], [9.6, 9.9, 20], [14.3, 9.9, 60], [18, 10.2, -20], [22.3, 9.9, 15],
  [7.4, 12.1, -35], [11.3, 12, 45], [15.9, 12.4, -10], [20.1, 12.2, 65], [24.5, 12.1, 25]];

const mix = (hex, other, part) => "#" + [1, 3, 5].map((i) =>
  Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part) + parseInt(other.slice(i, i + 2), 16) * part).toString(16).padStart(2, "0")).join("");
const light = (hex, part = 0.35) => mix(hex, "#ffffff", part);
const dark = (hex, part = 0.25) => mix(hex, "#1c0d05", part);
const p = (d, fill) => `<path fill="${fill}" d="${d}"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const oval = (x, y, rx, ry, fill, turn = 0) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ""}/>`;
const rect = (x, y, w, h, r, fill, turn = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${turn ? ` transform="rotate(${turn} ${x + w / 2} ${y + h / 2})"` : ""}/>`;
const line = (d, stroke, width) => `<path fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;

const GRAIN = {
  dot: (x, y, _t, c) => circle(x, y, 1.25, c),
  seed: (x, y, _t, c) => circle(x, y, 0.8, c),
  split: (x, y, t, c) => oval(x, y, 1.6, 1.1, c, t),
  long: (x, y, t, c) => rect(x - 1.6, y - 0.5, 3.2, 1, 0.5, c, t),
  flake: (x, y, t, c) => oval(x, y, 2, 1.15, c, t),
  bean: (x, y, t, c) => `<path fill="${c}" transform="translate(${x} ${y}) rotate(${t})" d="M-2.1-.3C-2.1-1.5-.9-1.7 0-1s2.1-.5 2.1.7S.9 1.3 0 1.3-2.1.9-2.1-.3z"/>`,
  none: () => "",
};

/** A heap in a steel katori, or in a brass or wooden bowl. */
const BOWLS = { steel: ["#b6bdc9", "#949dad", "#dfe4eb"], brass: ["#e0a33a", "#b97a25", "#f7cf74"], wood: ["#a9683f", "#85492b", "#cf9160"] };
const bowl = (grain, color, kind = "steel", second = "") => {
  const [body, shade, rim] = BOWLS[kind];
  const grains = SPOTS.map(([x, y, t], i) => GRAIN[grain](x, y, t, second && i % 3 === 0 ? second : i % 2 ? light(color, 0.3) : dark(color, 0.16))).join("");
  return p("M4.6 14.5C5.4 8.6 10.3 4.6 16 4.6s10.6 4 11.4 9.9z", color) + grains +
    p("M3.2 15h25.6c0 7.3-5 13-11.2 13h-3.2C8.2 28 3.2 22.3 3.2 15z", body) +
    p("M28.8 15c0 7.3-5 13-11.2 13h-2.4c5.300-.7 8.700-6 8.900-13z", shade) +
    rect(2, 13.4, 28, 3, 1.5, rim) + rect(11.5, 27, 9, 2.200, 1.1, shade);
};

/** A paper bag of flour with a round label. */
const WHEAT = (c) => line("M16 24.600v-8", c, 1) + [[13.9, 17.300, 40], [18.100, 17.300, -40], [13.9, 20, 40], [18.100, 20, -40], [13.9, 22.700, 40], [18.100, 22.700, -40]].map(([x, y, t]) => oval(x, y, 1.9, 0.95, c, t)).join("") + oval(16, 15.100, 0.95, 1.8, c);
const DOTS = (c) => [[13.400, 18], [16.200, 16.400], [18.800, 18.300], [14.500, 20.900], [17.700, 21.200]].map(([x, y]) => circle(x, y, 1.25, c)).join("");
const GRAINS = (c) => [[13.600, 17.500, 50], [17, 16.600, -30], [18.900, 19.400, 70], [14.600, 20.500, -20], [17, 22.400, 30]].map(([x, y, t]) => rect(x - 1.7, y - 0.6, 3.4, 1.2, 0.6, c, t)).join("");
const LABELS = { wheat: WHEAT, dots: DOTS, grains: GRAINS, none: () => "" };
const bag = (color, label = "wheat", ink = "#e09a2d") =>
  p("M8 8 9.300 3.600A1.500 1.500 0 0 1 10.700 2.500h10.600a1.500 1.500 0 0 1 1.400 1.100L24 8z", dark(color, 0.14)) +
  p("M7.500 7.500h17l.9 20a2.300 2.300 0 0 1-2.300 2.400H8.900a2.300 2.300 0 0 1-2.300-2.400z", color) +
  p("M21.500 7.500h3l.9 20a2.300 2.300 0 0 1-2.300 2.400h-2.300z", dark(color, 0.1)) +
  circle(16, 19.300, 6.300, "#fff8ec") + LABELS[label](ink);

/** A jute sack, open at the top. */
const sack = (color, grains, grain = "long") =>
  p("M7.300 11C3.600 15 3 21 3.800 26.300A3.200 3.200 0 0 0 7 29h18a3.200 3.200 0 0 0 3.200-2.700C29 21 28.400 15 24.700 11z", color) +
  p("M24.700 11c3.700 4 4.300 10 3.500 15.300A3.200 3.200 0 0 1 25 29h-4.500c3.500-5 4-12 2-18z", dark(color, 0.16)) +
  p("M7 10.500C8 6.400 11.800 4 16 4s8 2.400 9 6.500z", grains) +
  [[16, 6, 10], [12.300, 7.300, -30], [19.800, 7.200, 35], [10, 9.200, 20], [14.800, 9, 55], [18.200, 9.300, -15], [22.300, 9.200, 20]].map(([x, y, t], i) => GRAIN[grain](x, y, t, i % 2 ? light(grains, 0.5) : dark(grains, 0.13))).join("") +
  rect(5.800, 9.300, 20.400, 3.400, 1.700, light(color, 0.28)) + line("M9.500 17.500v7M13.500 17v8.500M18 17v8.500", dark(color, 0.13), 0.9);

/** A sealed packet with crimped ends and a picture on the front. */
const PICTURES = {
  none: () => "",
  biscuit: () => circle(16, 17, 5, "#e19747") + circle(16, 17, 3.700, "#f3ad61") + [[14.300, 15.700], [17.700, 15.700], [16, 18.600]].map(([x, y]) => circle(x, y, 0.7, "#b06a2c")).join(""),
  chip: () => oval(14.400, 16, 4, 2.800, "#ffd35a", -25) + oval(18, 19, 4, 2.800, "#f9b52f", 20),
  noodle: () => line("M11.300 15.200c1.600-2 3.100-2 4.700 0s3.100 2 4.700 0M11.300 18c1.600-2 3.100-2 4.700 0s3.100 2 4.700 0M11.300 20.800c1.600-2 3.100-2 4.700 0s3.100 2 4.700 0", "#ffe07a", 1.400),
  mix: () => [[13, 15, 20], [17, 14.600, -30], [19.300, 17.600, 60], [14, 18.700, -15], [17, 20.600, 30]].map(([x, y, t], i) => rect(x - 2.200, y - 0.6, 4.400, 1.200, 0.600, i % 2 ? "#ffd15c" : "#ffb02e", t)).join(""),
  chunks: () => [[13.600, 16], [17.900, 15.400], [15.900, 19], [19.300, 19.400]].map(([x, y]) => circle(x, y, 2, "#d9a566")).join(""),
  drop: () => p("M16 11.800s-4.200 4.900-4.200 7.700a4.200 4.200 0 0 0 8.400 0c0-2.800-4.200-7.700-4.200-7.700z", "#fff"),
  flower: () => [0, 72, 144, 216, 288].map((t) => `<ellipse cx="16" cy="14" rx="1.700" ry="2.700" fill="#fff" transform="rotate(${t} 16 17)"/>`).join("") + circle(16, 17, 1.600, "#ffc83d"),
  star: () => p("m16 11.500 1.600 3.500 3.900.4-2.900 2.600.8 3.800-3.400-1.900-3.400 1.900.8-3.800-2.900-2.600 3.900-.4z", "#fff"),
  leaf: () => p("M11.500 21.500c-.5-6 3.500-9.500 9.500-9.500.5 6-3.500 9.800-9.500 9.500z", "#86d72f") + line("M12.500 20.500 18.500 14.500", "#44911b", 0.9),
  cup: () => p("M11.500 14h8v4.500a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3z", "#fff") + line("M19.500 15.200h1a1.600 1.600 0 0 1 0 3.200h-1", "#fff", 1.100),
  rows: () => [13.500, 16.500, 19.500].map((y) => rect(11, y, 10, 1.700, 0.850, "#fff")).join(""),
  sun: () => circle(16, 17, 3, "#ffd23e") + [0, 45, 90, 135].map((t) => `<path stroke="#ffd23e" stroke-width="1.300" stroke-linecap="round" d="M16 11.700v10.600" transform="rotate(${t} 16 17)"/>`).join("") + circle(16, 17, 2.500, "#ffb02e"),
};
const TEETH = (y, up) => Array.from({ length: 7 }, (_, i) => `l1.430 ${up ? -1.300 : 1.300} 1.430 ${up ? 1.300 : -1.300}`).join("");
const packet = (color, picture = "none", band = "") =>
  p(`M6 5${TEETH(5, true)}v22${Array.from({ length: 7 }, () => "l-1.430 1.300-1.430-1.300").join("")}z`, dark(color, 0.18)) +
  rect(6, 6.200, 20, 19.600, 1, color) + p("M22.500 6.200H25a1 1 0 0 1 1 1v17.600a1 1 0 0 1-1 1h-2.500z", dark(color, 0.12)) +
  (band ? rect(6, 11, 20, 12, 0, band) : "") + PICTURES[picture]();

/** A carton, as spices, tea and cereals come in. */
const box = (color, picture = "none", top = "") =>
  p("M6.500 7.500 9 4h17l-2.500 3.500z", top || light(color, 0.35)) + p("M23.500 7.500 26 4v20.500L23.500 28z", dark(color, 0.3)) +
  rect(6.500, 7.500, 17, 21, 0.800, color) + `<g transform="translate(-1 1)">${PICTURES[picture]()}</g>`;
const spiceBox = (color, heap) => box(color, "none") + rect(8.500, 10, 13, 2.600, 0.700, "#fff") +
  p("M9 23.500c.8-4.200 3.300-6.600 6-6.600s5.200 2.400 6 6.600z", heap) + rect(8.500, 23.300, 13, 2, 1, light(color, 0.55));

/** A glass jar with a lid. */
const jar = (inside, lid, label = "") =>
  rect(8.500, 2.500, 15, 4.400, 1.400, lid) + rect(8.500, 5.200, 15, 1.700, 0.800, dark(lid, 0.22)) +
  p("M8.300 7h15.400c1.900 1 2.900 2.600 2.900 4.700v14.700a3.300 3.300 0 0 1-3.300 3.300H8.700a3.300 3.300 0 0 1-3.300-3.300V11.700C5.400 9.600 6.400 8 8.300 7z", "#c8e6fb") +
  p("M5.400 13h21.200v13.400a3.300 3.300 0 0 1-3.300 3.300H8.700a3.300 3.300 0 0 1-3.300-3.300z", inside) +
  (label ? rect(5.400, 16.500, 21.200, 8, 0, label) + circle(16, 20.500, 2.400, inside) : "") + rect(22.300, 10, 1.900, 15, 0.950, "#ffffff99");

/** Bottles: oil, sauce and syrup; pump; slim; cleaner with a bent neck; spray can. */
const bottle = (inside, cap, label = "#ffffff", mark = "") =>
  rect(12.800, 1.800, 6.400, 4.200, 1.200, cap) + p("M13.500 6h5v2.300c0 1.200 4.700 2.700 4.700 6.700v12a3 3 0 0 1-3 3h-8.400a3 3 0 0 1-3-3V15c0-4 4.700-5.500 4.700-6.700z", inside) +
  p("M18.500 8.300c0 1.200 4.700 2.700 4.700 6.700v12a3 3 0 0 1-3 3h-2z", dark(inside, 0.12)) + rect(8.800, 16, 14.400, 8.500, 0, label) + (mark ? circle(16, 20.200, 2.600, mark) : "");
const can5 = (inside, cap) =>
  rect(18, 2.300, 5.600, 3.600, 1, cap) + line("M9 9.500V7A2.500 2.500 0 0 1 11.500 4.500H15", dark(inside, 0.25), 2) +
  p("M7.500 8.500h12l1-2.500h3l1 2.700c.7.400 1 1.200 1 2V27a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3V9.500a1 1 0 0 1 1-1z", inside) + p("M21.500 6h2l1 2.700c.7.400 1 1.200 1 2V27a3 3 0 0 1-3 3h-2z", dark(inside, 0.12)) +
  rect(9, 14, 11, 10, 1, "#fff8ec") + p("M14.500 15.300s-3.200 3.600-3.200 5.600a3.200 3.200 0 0 0 6.400 0c0-2-3.200-5.600-3.200-5.600z", "#ffb02e");
const pump = (inside, cap, mark) =>
  p("M14.700 7V3.700H10a1.400 1.400 0 0 1 0-2.700h6.600a1.700 1.700 0 0 1 1.700 1.700V7z", cap) + rect(12.300, 6.300, 8.400, 3.200, 1, dark(cap, 0.15)) +
  p("M11.800 9.500h9.400c2 .7 3.300 2.300 3.300 4.500v12.700a3.300 3.300 0 0 1-3.300 3.300h-9.400a3.300 3.300 0 0 1-3.300-3.300V14c0-2.200 1.300-3.800 3.300-4.500z", inside) + rect(8.500, 15.500, 16, 9, 0, light(inside, 0.72)) + circle(16.500, 20, 2.700, mark);
const slim = (body, cap, label, mark = body) =>
  p("M11.500 1.800h9a1.300 1.300 0 0 1 1.300 1.300V8H10.200V3.100a1.300 1.300 0 0 1 1.300-1.300z", cap) +
  p("M9.300 8h13.400c1 1.200 1.500 2.800 1.500 4.600v14.100a3.300 3.300 0 0 1-3.300 3.300h-9.800a3.300 3.300 0 0 1-3.300-3.300V12.600c0-1.800.5-3.400 1.500-4.600z", body) + rect(7.800, 13.500, 16.400, 10.500, 0, label) + circle(16, 18.700, 3, mark);
const cleaner = (body, cap, label) =>
  p("M9 3.500 14.500 2l1.700 4.600-5.500 1.900z", cap) + p("M11.400 7.800 16.100 6.300C18 9.500 23.500 10 23.500 16v10.700A3.300 3.300 0 0 1 20.200 30h-7.900A3.300 3.300 0 0 1 9 26.700V16c0-3.500 2.400-5 2.400-8.200z", body) +
  p("M18.200 9c2.400 1.500 5.300 2.800 5.300 7v10.700a3.300 3.300 0 0 1-3.300 3.300H18c2.500-6 2.500-14 .2-21z", dark(body, 0.15)) + rect(9, 16.500, 14.500, 8.500, 0, label) + line("m12.800 20.800 2.300 2.300 4.300-4.500", body, 1.700);
const spray = (body, cap, mark) =>
  rect(11.500, 2, 9, 5, 1.600, cap) + p("M10.300 7h11.400c1.300.7 2 1.800 2 3.300v17a2.700 2.700 0 0 1-2.700 2.700H11a2.700 2.700 0 0 1-2.700-2.700v-17c0-1.500.7-2.600 2-3.300z", body) + rect(20, 9.500, 1.700, 18, 0.850, light(body, 0.3)) + mark;
const trigger = (inside, top) =>
  p("M10 3.500A1.500 1.500 0 0 1 11.500 2h8A3.500 3.500 0 0 1 23 5.500V7h-4v3h-5V7.500h-1l-1.500 3-1.800-.8L11 6.500h-1z", top) + p("M12.500 10h7.500c2.500 1.500 4 3.500 4 7v10a3 3 0 0 1-3 3h-9.500a3 3 0 0 1-3-3V17c0-3.500 1.500-5.500 4-7z", inside) + rect(8.500, 17.500, 15.500, 7.500, 0, "#ffffffd9") + line("m13 21 2.300 2.300 4.300-4.500", dark(inside, 0.2), 1.600);

/** Tubes, bars and blocks. */
const tube = (body, cap, stripe) =>
  `<g transform="rotate(-38 16 16)">${p("M3 10.500h3l17 1.700v7.600l-17 1.700H3z", body)}${p("M3 10.500h3v11H3z", dark(body, 0.16))}${p("M9 10.800l8 .8v8.800l-8 .8z", stripe)}${rect(23, 12.500, 6, 7, 1.400, cap)}</g>`;
const bar = (color, wrap, mark = "") =>
  p("M4 13.500 20 8l8.500 4.500-16 6.500z", light(color, 0.35)) + p("M4 13.500 12.500 19v7L4 20.300z", dark(color, 0.1)) + p("M12.500 19l16-6.500v6.800L12.500 26z", color) + (wrap ? p("M17 17.200l7-2.900v6.800l-7 3z", wrap) + p("M8.800 11.900l5.500 3.300 2.700 2 7-2.900-3-1.600-5-2.900z", light(wrap, 0.3)) : "") + mark;
const block = (color, dots = "") => p("M3.500 14 18 8.500l10.500 5-14 6.500z", light(color, 0.5)) + p("M3.500 14l11 6v7.500l-11-6.200z", dark(color, 0.07)) + p("M14.500 20l14-6.500V21l-14 6.500z", color) + dots;
const tub = (color, lid, mark = PICTURES.none()) => p("M5.500 11h21l-2 16.500a2.500 2.500 0 0 1-2.500 2.200H10a2.500 2.500 0 0 1-2.500-2.200z", color) + p("M22 11h4.500l-2 16.500a2.500 2.500 0 0 1-2.500 2.200h-2.500z", dark(color, 0.1)) + rect(3.800, 7.300, 24.400, 4.700, 1.800, lid) + `<g transform="translate(0 3)">${mark}</g>`;

/** Plants. */
const greens = (leaf, stem, tie = "#e5484d", shape = "round") => {
  const leaves = [[9, 9, -32], [16, 6, 0], [23, 9, 32], [11.800, 13, -18], [20.200, 13, 18], [16, 12, 0]];
  const one = { round: (x, y, t, c) => oval(x, y, 4, 5, c, t), thin: (x, y, t, c) => oval(x, y, 2.300, 4.800, c, t),
    frill: (x, y, t, c) => `<g transform="rotate(${t} ${x} ${y})">${[[-2.300, 1], [2.300, 1], [0, -2], [0, 2]].map(([a, b]) => circle(x + a, y + b, 2.300, c)).join("")}</g>` }[shape];
  return leaves.map(([x, y]) => line(`M16 29 ${x} ${y}`, stem, 1.500)).join("") + leaves.map(([x, y, t], i) => one(x, y, t, i % 2 ? dark(leaf, 0.17) : leaf)).join("") + p("M12.300 20.500h7.400l.5 3h-8.400z", tie);
};
const fruit = (color, top = "", more = "") => circle(16, 17.800, 11.700, color) + p("M21.500 7.500a11.700 11.700 0 0 1-9 21.400c9 .6 14.500-11.500 9-21.400z", dark(color, 0.13)) + oval(11.300, 12.500, 2.600, 1.700, light(color, 0.45), -40) + more + top;
const LEAF_TOP = p("M16 7c.5-3.500 3.500-5 7-4.500C22.500 6 19.500 7.500 16 7z", "#00b25b") + line("M16 8.500c0-1.500-.3-3-1.200-4.300", "#6d4534", 1.400);
const pods = (color, n = 3) => [[-7, 0], [0, 0], [7, 0]].slice(0, n).map(([dx], i) => `<g transform="translate(${dx} ${i === 1 ? -1 : 1}) rotate(${-8 + i * 8} 16 16)">${p("M13 6.500h6l-1 18.500c-.3 3.300-3.700 3.300-4 0z", i % 2 ? dark(color, 0.1) : color)}${line("M16 9v14", dark(color, 0.3), 0.9)}${p("M12.300 7.500c0-2.500 2.500-2.700 3-5h1.400c.5 2.300 3 2.500 3 5z", "#44911b")}</g>`).join("");
const stick = (color, width, bends) => bends.map((d, i) => line(d, i % 2 ? dark(color, 0.18) : color, width)).join("");

/** Nuts and whole spices, scattered as on a plate. */
const scatter = (shape, spots) => spots.map(([x, y, t, s = 1]) => `<g transform="translate(${x} ${y}) rotate(${t}) scale(${s})">${shape}</g>`).join("");
const FIVE = [[10, 9, -30], [22, 10, 35], [16, 17, 5], [8.500, 23, 60], [23.500, 23.500, -50]];
const CASHEW = p("M-5.500-.8C-5.500-5 0-6 3-3.300 5.500-1 5.600 3 3.200 4.300 1.300 5.200.3 3.600.6 2 .9.3-.5-.6-2-.1-3.500.4-5.500 1-5.500-.8z", "#f2d6a0") + p("M-4.500-1.500C-3.500-4 0-4.700 2.300-2.800", "none").replace('fill="none"', 'fill="none" stroke="#fdeecb" stroke-width="1.100" stroke-linecap="round"');
const ALMOND = p("M0-6c3.200 2.500 4.300 5.200 3.500 8C2.900 4.300 1.500 5.300 0 5.300S-2.900 4.300-3.500 2C-4.300-.8-3.200-3.500 0-6z", "#b5652f") + line("M-1-3c-.9 2-1 4-.5 6M1.200-3c.9 2 1 4 .5 6", "#8c4a20", 0.8);
const RAISIN = oval(0, 0, 3.600, 2.500, "#7a3b57") + line("M-2-.5c1.300-.8 2.700-.8 4 0M-1.500 1c1 .5 2 .5 3 0", "#56243b", 0.7);
const PISTA = p("M0-5.500C4-4 5-.5 4 2.500 3.300 4.700 1.700 5.300 0 5.300S-3.300 4.700-4 2.500C-5-.5-4-4 0-5.500z", "#e9cf9f") + p("M.4-5.300c-1.700 3-1.700 7 0 10.300 1.700-.2 2.900-1 3.500-2.800C4.800-.6 3.900-3.900.4-5.300z", "#8fbf4d");
const WALNUT = circle(0, 0, 5.300, "#c58a4e") + line("M0-5.200v10.400M-3.500-2.500c1.300 0 1.300 1.500 2.500 1.500M-4 1.500c1.300 0 1.300-1 2.800-.7M3.500-2.500c-1.300 0-1.300 1.500-2.500 1.500M4 1.500c-1.300 0-1.300-1-2.800-.7", "#925c2c", 0.9);
const DATE = oval(0, 0, 3.300, 5.200, "#7b3f1f") + line("M-1-3c-.8 2-.8 4 0 6M1.300-3c.6 2 .6 4 0 6", "#a5633a", 0.800) + rect(-1, -6, 2, 1.500, 0.700, "#c79a63");
const PUFF = circle(-1.300, 0, 3, "#f6ecd9") + circle(1.700, -0.800, 2.800, "#fffaf0") + circle(0.500, 2, 2.500, "#eadfc7") + circle(-0.700, -1.500, 0.700, "#b98a5b") + circle(2, 1.200, 0.600, "#b98a5b");
const CLOVE = rect(-0.9, -1, 1.800, 7, 0.900, "#6b3a1e") + p("M-3-2.500-1-4.500 0-3l1-1.500 2 2L1.300-.3h-2.600z", "#8a4f2b") + circle(0, -3.300, 1.500, "#a86a3c");
const CARDAMOM = oval(0, 0, 2.800, 5, "#9fbf5a") + line("M-1.100-3.500c-.5 2.300-.5 4.700 0 7M1.100-3.500c.5 2.300.5 4.700 0 7", "#6f8f36", 0.700) + rect(-0.500, -6, 1, 1.700, 0.500, "#b79a5e");
const PEPPER = circle(0, 0, 2.700, "#4a3a33") + line("M-1.300-.8c.9-.7 1.800-.7 2.700 0M-1.200.9c.8.500 1.700.5 2.500 0", "#75625a", 0.700);
const CHILLI = (c) => p("M-6.500 2C-3 4.500 3 3.500 6-3.500l-2.200-1.300C1.500-1 -2 1.200-6.500 2z", c) + line("M5-4.200c.5-1.200 1.300-1.800 2.300-2", "#6b8f2a", 1.200);
const TABLET = p("M-4-1.500 0-3.500l4 2v3l-4 2-4-2z", "#e8eef5") + p("M-4-1.500 0 .5v3l-4-2z", "#cdd7e3") + p("M0 .5l4-2v3l-4 2z", "#dbe3ed");

const ART = {
  // Grains and flours
  rice: () => sack("#d9a866", "#f8f4ea"), basmati: () => bag("#2f7d5b", "grains", "#c9b27c"), "rice-flour": () => bag("#dfe7ef", "grains", "#a9b8c9"),
  wheat: () => sack("#c98d4d", "#e5a94f", "split"), atta: () => bag("#f0b25a"), bajra: () => bowl("dot", "#a9a58c", "wood"), jowar: () => bowl("dot", "#efe3c4", "wood"),
  ragi: () => bowl("seed", "#8a3b2a", "wood"), oats: () => box("#e5484d", "sun"), maida: () => bag("#f5f0e6", "wheat", "#c9a468"), rava: () => bowl("seed", "#f3e3b8", "wood"),
  dalia: () => bowl("split", "#c99252", "wood"), poha: () => bowl("flake", "#f4ecda", "wood"), murmura: () => bowl("long", "#fbf6ea", "wood"), sabudana: () => bowl("dot", "#f7f7f9", "wood"),
  vermicelli: () => packet("#d9822b", "noodle"), besan: () => bag("#f6c945", "dots", "#d99a1c"), "idli-rava": () => bag("#8ab8e6", "dots", "#9fb0c4"), "corn-flour": () => box("#ffd54a", "sun", "#fff0b0"),
  "corn-flakes": () => box("#f2762e", "chip"), bhagar: () => bowl("seed", "#efe6cf", "wood"), rajgira: () => bowl("seed", "#dcb878", "wood"), muesli: () => box("#7a4fb5", "mix"),
  // Pulses
  "toor-dal": () => bowl("split", "#efb034"), "moong-dal": () => bowl("split", "#f7d75e"), "moong-chilka": () => bowl("split", "#f0d873", "steel", "#6c8f3a"), moong: () => bowl("dot", "#77963f"),
  "masoor-dal": () => bowl("split", "#f0804a"), "urad-dal": () => bowl("split", "#f4efe2"), "chana-dal": () => bowl("split", "#eda63a"), chana: () => bowl("bean", "#8a5a36"), chole: () => bowl("dot", "#ecd09a"),
  rajma: () => bowl("bean", "#8f2b33"), matki: () => bowl("dot", "#a8713f"), val: () => bowl("bean", "#dfe0b8"), chawli: () => bowl("bean", "#f2e6cd", "steel", "#4b372d"), "dry-peas": () => bowl("dot", "#e9dcae"),
  masoor: () => bowl("split", "#7d5642"), "green-peas-dry": () => bowl("dot", "#8fbf4f"), kulith: () => bowl("split", "#a8643c"), "soya-chunks": () => packet("#3f8f55", "chunks"), soybean: () => bowl("dot", "#ead6a0"),
  "roasted-chana": () => bowl("dot", "#d99a45"), dalwa: () => bowl("split", "#f5d48a"),
  // Sugar, salt and spices
  sugar: () => bowl("seed", "#fbfbfd", "brass"), jaggery: () => block("#c9772b"), salt: "salt", "chilli-powder": () => bowl("none", "#d4302b", "brass"), turmeric: () => bowl("none", "#f5a714", "brass"),
  cumin: () => bowl("long", "#a87b45", "brass"), mustard: () => bowl("seed", "#3d2a24", "brass"), "coriander-powder": () => bowl("none", "#b58a4c", "brass"),
  cardamom: () => scatter(CARDAMOM, FIVE), "star-anise": () => scatter([0, 45, 90, 135, 180, 225, 270, 315].map((t) => `<g transform="rotate(${t})">${p("M0-1.500C2.500-4 2.300-8.500 0-12c-2.300 3.500-2.500 8 0 10.500z", "#8a4a26")}${oval(0, -6.500, 0.900, 2, "#d99a5b")}</g>`).join("") + circle(0, 0, 2, "#6d3517"), [[16, 16, 0]]),
  cloves: () => scatter(CLOVE, FIVE), cinnamon: () => stick("#b5652f", 4.600, ["M7 23 22 6", "M12 26.500 26.500 10.500"]) + line("M8.200 22.300 21.500 7.300M13.200 25.800 25.800 11.600", "#8a4520", 1), pepper: () => scatter(PEPPER, [[10, 10, 0, 1.300], [19, 8, 20, 1.300], [15, 16.500, 50, 1.300], [24, 15.500, 80, 1.300], [9, 21.500, 10, 1.300], [19.500, 24, 30, 1.300]]),
  "whole-spices": () => scatter(CLOVE, [[9, 10, -30], [24, 22, 40]]) + scatter(CARDAMOM, [[22, 9, 30], [9, 23, -60]]) + scatter(PEPPER, [[16, 7, 0], [16, 25.500, 0], [27, 15, 0]]) + line("M10 19 21 14", "#b5652f", 3),
  "garam-masala": () => spiceBox("#b3261e", "#7a4a25"), "pickle-masala": () => spiceBox("#f29d1f", "#d4402b"), hing: () => jar("#f3d27a", "#e5484d", "#fff3d6"), fennel: () => bowl("long", "#a8b85a", "brass"), ajwain: () => bowl("seed", "#9c7a4a", "brass"),
  sesame: () => bowl("seed", "#f4e9cf", "brass"), "baking-soda": () => box("#3f8fd6", "star"), "rock-salt": () => bowl("split", "#f3b3a6", "brass"), tamarind: () => stick("#7b4526", 5.500, ["M6 21c3-8 9-7 11-12", "M14 26c2-7 9-7 11-13"]) + line("M9 16.500l1.500 1.500M14 12.500l1.500 1.500M17.500 20.500l1.500 1.500M22 16.500l1.500 1.500", "#a5683f", 1.200),
  fenugreek: () => bowl("split", "#cf9a35", "brass"), "dry-chilli": () => scatter(CHILLI("#b3261e"), [[13, 9, 0, 1.300], [20, 16, 15, 1.300], [13, 23, -5, 1.300]]), "coriander-seeds": () => bowl("dot", "#c9a86a", "brass"), poppy: () => bowl("seed", "#e6e3dc", "brass"),
  "bay-leaf": () => scatter(p("M0-10c4.500 4 5.500 11 0 18C-5.500 1-4.500-6 0-10z", "#7f9a52") + line("M0-8v18M0-3l2.300-1.700M0-3l-2.300-1.700M0 1.500l2.500-2M0 1.500l-2.500-2", "#5a7235", 0.900), [[11, 15, -25], [21, 17, 25]]),
  "kasuri-methi": () => spiceBox("#3e8e41", "#7f9a52"), "cumin-powder": () => bowl("none", "#a37a4b", "brass"), "pav-bhaji-masala": () => spiceBox("#e5484d", "#d98a2b"), "sambar-masala": () => spiceBox("#e07b1f", "#c4572b"), "chole-masala": () => spiceBox("#8e3b8c", "#a8643c"),
  "chicken-masala": () => spiceBox("#c0262d", "#b5442a"), "kitchen-king": () => spiceBox("#2f6fc4", "#d99a2b"), "chaat-masala": () => spiceBox("#2f9e8f", "#8a6a4a"), "tea-masala": () => spiceBox("#8a5a2b", "#b98a5b"),
  // Dairy
  milk: "glass-of-milk", "milk-powder": () => jar("#fffdf7", "#2f6fc4", "#cfe3fb"), ghee: () => jar("#f7c73c", "#e07b1f"), butter: "butter", paneer: () => block("#fbf7ec"), curd: () => tub("#f4f7fb", "#3f8fd6", PICTURES.drop().replaceAll("#fff", "#9cc7f0")),
  cheese: "cheese-wedge", buttermilk: () => packet("#59a7e8", "drop"), cream: () => tub("#fff4dd", "#f2b33d", PICTURES.drop().replaceAll("#fff", "#f7d58a")), shrikhand: () => tub("#ffd76b", "#e5484d", PICTURES.flower()), "condensed-milk": () => slim("#f1f5fa", "#b8c2cf", "#2f6fc4", "#fffdf7"), eggs: "egg",
  // Snacks, dry fruit, drinks
  makhana: () => scatter(PUFF, [[10, 9, 0, 1.250], [22, 9.500, 40, 1.250], [15.500, 17, 80, 1.250], [8.500, 24, 20, 1.250], [24, 22.500, 60, 1.250]]), peanuts: "peanuts", cashew: () => scatter(CASHEW, [[10.500, 10, -20, 1.150], [22, 12, 50, 1.150], [13, 23, 15, 1.150]]), almonds: () => scatter(ALMOND, [[10, 10.500, -25, 1.150], [21.500, 11, 30, 1.150], [15.500, 22, 5, 1.150]]),
  raisins: () => scatter(RAISIN, [[10, 9, -20, 1.250], [21, 9.500, 30, 1.250], [15.500, 16.500, -5, 1.250], [8.500, 23, 30, 1.250], [22.500, 23.500, -30, 1.250]]), khari: () => [0, 1, 2, 3].map((i) => rect(4 + i * 0.800, 20.500 - i * 4, 24 - i * 1.600, 4.600, 2, i % 2 ? "#f6c26b" : "#dd9a3f")).join("") + line("M8 10.500h15M9 14.500h14M8 18.500h16", "#fbe0a4", 0.900),
  biscuits: () => packet("#f4b73b", "biscuit", "#d9302b"), namkeen: () => packet("#d9302b", "mix"), chips: () => packet("#f2c230", "chip", "#d9302b"), noodles: () => packet("#ffc928", "noodle", "#d9302b"), bread: "bread",
  papad: () => circle(16, 16, 13, "#f0cf8a") + circle(16, 16, 11.300, "#f7deA6".toLowerCase()) + [[11, 11], [17.500, 9.500], [22, 14], [13, 17.500], [19, 19.500], [12, 22.500], [23, 20], [17, 14]].map(([x, y], i) => circle(x, y, i % 2 ? 0.8 : 1.100, i % 3 ? "#c08a3e" : "#5b3a22")).join(""),
  pickle: () => jar("#b5632a", "#f2b33d", "#f6e7c8"), ketchup: () => bottle("#d9302b", "#ffffff", "#ffffff", "#d9302b"), tea: () => box("#3e8e41", "leaf"), coffee: () => jar("#5b3423", "#2b1a12", "#d9302b"), glucose: () => box("#f29d1f", "star", "#fff0c2"), coconut: "coconut",
  "dry-coconut": () => p("M3 13a13 13 0 0 0 26 0z", "#7b4a2b") + p("M4.800 13a11.200 11.200 0 0 0 22.400 0z", "#fffaf0") + oval(16, 13, 13, 3.800, "#8f5a36") + oval(16, 13, 11, 2.900, "#fffdf7") + oval(16, 13.300, 7, 1.500, "#e9e0cf"),
  pista: () => scatter(PISTA, [[10, 10, -25, 1.150], [21.500, 11, 30, 1.150], [15, 22, 5, 1.150]]), walnuts: () => scatter(WALNUT, [[10.500, 11, 0, 1.200], [21.500, 19.500, 30, 1.200]]), dates: () => scatter(DATE, [[9.500, 12, -30, 1.100], [18, 10.500, 15, 1.100], [24, 20, 40, 1.100], [13.500, 23, 60, 1.100]]), rusk: () => scatter(rect(-7, -3.500, 14, 7, 2.600, "#d9923f") + rect(-5.800, -2.500, 11.600, 5, 1.800, "#f3bd6a") + line("M-3-.5h1M1 .8h1M3.500-.8h.8", "#c98234", 0.900), [[15, 10, -14], [17, 18, 8], [14.500, 25, -6]]),
  jam: () => jar("#c2274b", "#f4f4f6", "#fff3e6"), honey: "honey-pot", chocolate: "chocolate-bar", pasta: "spaghetti", "frozen-peas": () => packet("#3f8fd6", "none") + [[12.500, 15], [16.500, 13.800], [20, 16], [14, 19], [18, 19.700]].map(([x, y]) => circle(x, y, 2.100, "#86d72f")).join(""), "health-drink": () => jar("#6b3a1e", "#e5484d", "#ffb02e"),
  sharbat: () => bottle("#d4265a", "#f2b33d", "#fff3e6", "#e5484d"), "cold-drink": () => bottle("#4a2a20", "#e5484d", "#e5484d", "#ffffff"),
  // Oils
  oil: () => can5("#f7c436", "#e5484d"), "groundnut-oil": () => bottle("#f2b632", "#3e8e41", "#fff8ec", "#d99a45"), "mustard-oil": () => bottle("#d98e1a", "#f7d75e", "#fff8ec", "#f5c518"), vanaspati: () => tub("#f5d547", "#3e8e41", PICTURES.leaf()), "coconut-oil": () => slim("#3f8fd6", "#2b6fb3", "#eaf4ff", "#fffdf7"), "sesame-oil": () => bottle("#b8742a", "#7b3f1f", "#fff8ec", "#e9dcae"),
  // Vegetables and fruit
  potato: "potato", onion: () => "", tomato: "tomato", garlic: "garlic", ginger: "ginger-root", brinjal: "eggplant", mango: "mango", apple: "red-apple", banana: "banana",
  "green-chilli": () => scatter(CHILLI("#3fa34d"), [[13, 9.500, 0, 1.350], [20, 16.500, 15, 1.350], [13, 23.500, -5, 1.350]]), "coriander-leaves": () => greens("#4fb04a", "#8ccf5f", "#f2b33d", "frill"), "curry-leaves": () => line("M16 29V6", "#5b7f2f", 1.500) + [[10.500, 8, -50], [21.500, 8, 50], [9.500, 14, -60], [22.500, 14, 60], [10, 20, -60], [22, 20, 60], [16, 5.500, 0]].map(([x, y, t], i) => oval(x, y, 2.600, 5.200, i % 2 ? "#3f8f3a" : "#55a84a", t)).join(""),
  spinach: () => greens("#2f9e44", "#9ad07a"), "methi-leaves": () => greens("#58b368", "#a5d79a", "#e07b1f", "thin"), lemon: "lemon",
  cauliflower: () => p("M3 17c0 8 6 12.500 13 12.500S29 25 29 17c-3 2-5 1-6-1H9c-1 2-3 3-6 1z", "#6ab04c") + [[10, 13, 4.600], [16, 9.500, 5.200], [22, 13, 4.600], [13, 16.500, 4.600], [19, 16.500, 4.600]].map(([x, y, r], i) => circle(x, y, r, i % 2 ? "#fffbef" : "#f2ead4")).join("") + [[11, 12], [16, 8], [20.500, 12.500], [14, 15.500], [19, 16]].map(([x, y]) => circle(x, y, 1.100, "#ddd2b4")).join("") + p("M5 17.500C6 24 10 28 16 29.500 9 30 3 25.500 3 17c.700.400 1.300.600 2 .500zM27 17.500C26 24 22 28 16 29.500 23 30 29 25.500 29 17c-.700.400-1.300.600-2 .500z", "#3f8f3a"),
  cabbage: () => circle(16, 16.500, 12.500, "#8fcf5a") + p("M16 4c-7 2-11 8-9.500 16 2.500-7 6-10 9.500-16zM16 4c7 2 11 8 9.500 16C23 13 19.500 10 16 4z", "#6ab04c") + line("M16 6v22M16 13c-3 .5-5 2.500-6 5.500M16 13c3 .5 5 2.500 6 5.500M16 20c-2 .3-3.500 1.500-4.500 3.500M16 20c2 .3 3.500 1.500 4.500 3.500", "#d4f0b0", 1.100),
  okra: () => pods("#5ea23f"), capsicum: "bell-pepper", carrot: "carrot", cucumber: "cucumber", beetroot: () => stick("#4fb04a", 2, ["M15 11C14 7 11 5 9 3", "M16 11V2.500", "M17 11c1-4 4-6 6-8"]) + [[9, 4, -40], [16, 3.500, 0], [23, 4, 40]].map(([x, y, t]) => oval(x, y, 2.300, 3.200, "#3f8f3a", t)).join("") + p("M16 9.500c7 0 10 4 10 8.500 0 5-5 8-8.500 9.200-.5 1.300-1 2.300-1.500 3.300-.5-1-1-2-1.500-3.300C11 26 6 23 6 18c0-4.500 3-8.500 10-8.500z", "#a61e56") + p("M20 10.300c4 1.200 6 4.300 6 7.700 0 5-5 8-8.500 9.200-.5 1.300-1 2.300-1.500 3.300 2-6 6-12 4-20.200z", "#85133f") + oval(11.500, 15, 1.700, 2.600, "#cf4d80", 20),
  "green-peas": "pea-pod", "french-beans": () => stick("#5ea23f", 3.200, ["M5 24C12 22 18 14 20 5", "M10 27.500C17 25 23 18 25 9", "M16 29c6-2.500 10-8 11-14"]), "bottle-gourd": () => p("M20 3.500c3 0 4.300 2 4 5-.4 4 3 7 3 12.500 0 5.500-4.500 9-10.500 9S5.500 27 5.500 21.500c0-6 6.500-7.500 9-12 1.700-3 2.500-6 5.500-6z", "#a9d46a") + p("M20 3.500c3 0 4.300 2 4 5-.4 4 3 7 3 12.500 0 5.500-4.500 9-10.500 9 7-5 7.500-15 3.500-26.500z", "#86b94a") + line("M21 4c.3-1.300 1-2 2-2.500", "#44911b", 1.800) + oval(11, 19, 1.600, 3.200, "#cdeb9c", 30),
  "bitter-gourd": () => p("M25.500 3.500c3 4-1 14-8 20C12 28.500 6.500 30 4.500 28 2.500 25.500 5 19 10 13c5-6 12-12.500 15.500-9.500z", "#5ea23f") + [[22, 8], [18, 11], [22, 12.500], [14, 15], [18, 16.500], [10.500, 19], [14, 20.500], [8, 23.500], [11, 24]].map(([x, y], i) => circle(x, y, 1.500, i % 2 ? "#86c95f" : "#478430")).join("") + line("M25.500 4c.5-1 1.200-1.700 2-2", "#44911b", 1.700),
  drumstick: () => stick("#6c9a45", 3, ["M5 25.500 21 4.500", "M10 28 25.500 7", "M16 29.500 28 13"]) + line("M8 21.500l1.500 1M12 16.500l1.500 1M16 11l1.500 1M14 22.500l1.500 1M18 17l1.500 1M22 12l1.500 1", "#4d7430", 1), "sweet-potato": "roasted-sweet-potato", orange: "tangerine", "sweet-lime": () => fruit("#d5dc4a", LEAF_TOP),
  pomegranate: () => fruit("#d4304a", p("M12.500 8.500 11.500 2l3 2.500L16 1.500l1.500 3 3-2.500-1 6.500z", "#b01f3c"), p("M19 13c3 0 6 2.500 6 6s-3 6.500-6 6.500c-2.500-3.500-2.500-9 0-12.500z", "#fff0e0") + [[20.500, 16.500], [22.700, 18.500], [20.700, 20], [22.300, 22], [20.300, 23]].map(([x, y]) => circle(x, y, 1.150, "#e5214a")).join("")),
  grapes: "grapes", papaya: () => `<g transform="rotate(28 16 16)">${oval(16, 16.500, 8.800, 13, "#f0932b")}${oval(16, 16.500, 7.300, 11.400, "#ff7f45")}${oval(16, 17, 3.300, 7, "#ffb27a")}${[[15, 12], [17, 13.500], [15, 15.500], [17, 17], [15, 19], [17, 20.700], [16, 22.500]].map(([x, y]) => circle(x, y, 1.050, "#3b2a24")).join("")}</g>`,
  guava: () => fruit("#a8cf57", p("M14.500 7l-.5-3h4l-.5 3z", "#6d4534"), p("M19 12c3.300 0 6.500 3 6.500 7s-3.200 7-6.500 7c-2.500-4-2.500-10 0-14z", "#ff9aa8") + [[21, 16.500], [22.700, 19], [21, 21.500]].map(([x, y]) => circle(x, y, 0.800, "#fff3d6")).join("")), watermelon: "watermelon",
  // Personal care
  "bath-soap": "soap", toothpaste: () => tube("#f4f6fa", "#e5484d", "#e5484d"), toothbrush: "toothbrush", shampoo: () => slim("#2b6fb3", "#1c4d85", "#eaf4ff"), handwash: () => pump("#4fb0a5", "#f4f6fa", "#2f9e8f"), "hair-colour": () => box("#2b2230", "flower", "#5c4a68"), antiseptic: () => bottle("#c9791f", "#3e8e41", "#3e8e41", "#ffffff"),
  "sanitary-pads": () => packet("#f28ab2", "flower"), "hair-oil": () => bottle("#8fbf3f", "#3e8e41", "#fff8ec", "#58a13a"), "face-wash": () => tube("#58b368", "#f4f6fa", "#e9f7ea"), "talcum-powder": () => slim("#f7c6d6", "#e78aa9", "#ffffff", "#f28ab2"), "body-lotion": "lotion-bottle", razor: "razor",
  // Household
  detergent: () => packet("#2f6fc4", "star", "#3e8e41"), "washing-soap": () => bar("#3f8fd6", "#f4f6fa"), "fabric-conditioner": () => slim("#7cb7ef", "#f28ab2", "#ffffff", "#f28ab2"), "dish-bar": () => bar("#8fcf3f", "#ffd23e"), "dish-liquid": () => slim("#f5d028", "#3e8e41", "#3e8e41", "#f5e66b"), "toilet-cleaner": () => cleaner("#1f5fbf", "#e5484d", "#ffffff"), "floor-cleaner": () => cleaner("#f29d1f", "#2f6fc4", "#ffffff"), "bathroom-cleaner": () => cleaner("#d9302b", "#f4f6fa", "#ffffff"),
  broom: "broom", "insect-spray": () => spray("#d9302b", "#2b2230", "") + `<g transform="translate(8.500 13) scale(.44)">MOSQUITO</g>`, "mosquito-repellent": () => rect(7, 12, 18, 17, 4, "#f4f6fa") + rect(7, 23, 18, 6, 3, "#d5dce6") + rect(12, 5, 8, 9, 1.500, "#e5484d") + rect(13.500, 2, 1.800, 4, 0.800, "#8d98a8") + rect(16.700, 2, 1.800, 4, 0.800, "#8d98a8") + circle(16, 19, 2.300, "#e5484d"),
  incense: () => line("M9 29 20 7M14 29.500 22.500 9M19 30 25 12", "#b5835a", 1.300) + line("M15 17 20 7M18.300 19.200 22.500 9M21.800 21.500 25 12", "#8e3b8c", 2.400) + circle(20, 6.700, 1.300, "#ff822d") + circle(22.600, 8.600, 1.200, "#ff822d") + line("M19.500 5c-2.500-1.500.5-2.500-1-4.300M9 12c-3-2 1-4-1.500-7", "#b9bfc9", 1.100), matchbox: () => p("M3 13 20 8l9 4.500-17 5.500z", "#ffd23e") + p("M3 13l9 5v7.500l-9-5z", "#b3261e") + p("M12 18l17-5.500V20l-17 5.500z", "#e5484d") + p("M14 19.800l13-4.200v2.700l-13 4.200z", "#6d4534") + line("M17 8 22.500 3.500M21 9.300 26.500 5", "#e9cf9f", 1.300) + circle(22.800, 3.200, 1.400, "#b3261e") + circle(26.800, 4.700, 1.400, "#b3261e"),
  camphor: () => scatter(TABLET, [[10.500, 11, 0, 1.300], [22, 13, 0, 1.300], [15, 22.500, 0, 1.300]]), "cotton-wicks": "diya-lamp", "surf-excel": () => packet("#1c5fbf", "sun", "#f4f6fa"), "liquid-detergent": () => can5("#5b7fd6", "#f29d1f").replace("#ffb02e", "#3f8fd6"), scrubber: "sponge", "glass-cleaner": () => trigger("#4aa8e8", "#2f6fc4"), "garbage-bags": () => p("M9 9c-4 5-6 11-5 17 .4 2.300 2 3.500 4 3.500h16c2 0 3.600-1.200 4-3.500 1-6-1-12-5-17z", "#3a3f4a") + p("M23 9c4 5 6 11 5 17-.4 2.300-2 3.500-4 3.500h-5C23 23 24 15 21 9z", "#2a2e37") + p("M9 9.500C8 7 9 4.500 10.500 2.500 12 4.500 14 4 16 2.500c2 1.500 4 2 5.500 0C23 4.500 24 7 23 9.500z", "#4a505d") + rect(8.500, 8.300, 15, 2.700, 1.300, "#e5484d") + line("M10 15c-1.300 3-1.800 6-1.500 9", "#6b7280", 1.300),
  foil: () => rect(3, 11.500, 21, 9, 4.500, "#c3cbd6") + rect(3, 13, 21, 2, 1, "#e6ebf2") + circle(24, 16, 4.500, "#a3adbc") + circle(24, 16, 2, "#6d4534") + p("M5 18h17v9.500l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500-2 1.500L8 26l-2 1.500-1-.7z", "#dbe2eb"), tissue: () => p("M4 14h24v12.500a2.500 2.500 0 0 1-2.500 2.500h-19A2.500 2.500 0 0 1 4 26.500z", "#59a7e8") + p("M4 14h24v4H4z", "#3f8fd6") + oval(16, 14, 7, 1.900, "#2b6fb3") + p("M10 14c1-5 0-8 3-11.500 1.500 2 3 1 4.500 0C20 6 21.500 9 22 14z", "#ffffff") + p("M17.500 2.500C20 6 21.500 9 22 14h-4c1-4 .7-8-.5-11.500z", "#e3eaf3"),
  dhoop: () => p("M12 29 14.500 11h3L20 29z", "#8a5a36") + p("M17 11h.5L20 29h-3z", "#6d4534") + circle(16, 11, 1.700, "#ff822d") + line("M16 8.500c-3-2 2-3.500-.5-7M19.500 7c-1.800-1.300 1-2.500-.3-4.500", "#b9bfc9", 1.200) + oval(16, 29, 9, 1.700, "#b6bdc9"), "lamp-oil": () => bottle("#f5b62e", "#b3261e", "#fff3d6", "#ff822d"), battery: "battery",
};
/** Shown for items the price book has never heard of. */
const CATEGORY_ART = {
  Grains: () => sack("#d9a866", "#e5a94f", "split"), Pulses: () => bowl("split", "#efb034"), Spices: () => bowl("none", "#d4302b", "brass"), Oils: () => can5("#f7c436", "#e5484d"), Dairy: "glass-of-milk", Snacks: "cookie", Beverages: "hot-beverage",
  Vegetables: "leafy-green", Fruits: "red-apple", "Personal Care": "lotion-bottle", Household: "bucket", Other: "shopping-bags",
};

/** Pictures people choose for themselves. Their order is saved with each person, so new ones go at the end. */
const FACES = [
  "woman-medium", "man-medium", "old-woman-medium", "old-man-medium", "girl-medium", "boy-medium",
  "woman-with-headscarf-medium", "man-wearing-turban-medium", "man-beard-medium", "woman-medium-dark",
  "man-medium-dark", "man-bald-medium", "cat-face", "dog-face", "panda", "lion", "tiger-face", "owl", "parrot", "rabbit-face",
];

/** The brand's basket and the two roles, drawn as in the web app's Logo.tsx and RoleAvatar.tsx. */
const INK = "#1c1712";
const smile = (y) => `<circle cx="80" cy="${y}" r="7.5" fill="${INK}"/><circle cx="120" cy="${y}" r="7.5" fill="${INK}"/>` +
  `<path d="M82 ${y + 17}q18 17 36 0" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>`;
const BRAND = {
  "basket-handle": [512, `<path d="M152 214 216 106M360 214 296 106" fill="none" stroke="#fff" stroke-width="34" stroke-linecap="round"/>`],
  "basket-front": [512, `<rect x="68" y="188" width="376" height="66" rx="24" fill="#fff"/><path d="M98 274h316l-29 122a42 42 0 0 1-41 32H168a42 42 0 0 1-41-32Z" fill="#fff"/>`],
  tick: [512, `<path d="m196 346 42 42 80-82" fill="none" stroke="#f77e2d" stroke-width="36" stroke-linecap="round" stroke-linejoin="round"/>`],
  maker: [200, `<rect x="48" y="42" width="104" height="126" rx="14" fill="#fff"/><path d="M74 32v20M100 32v20M126 32v20" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>${smile(84)}` +
    `<path d="M66 130h48M66 148h32" stroke="#f77e2d" stroke-width="8" stroke-linecap="round"/><g transform="rotate(38 146 132)"><path d="M136 86h20v70l-10 18-10-18Z" fill="#ffd45c"/>` +
    `<path d="M136 86h20v14h-20Z" fill="#ff8fa0"/><path d="m142.500 167.700 3.500 6.300 3.500-6.300Z" fill="${INK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>`],
  shopper: [200, `<path d="M66 92 52 44l18 8 8-20 12 20 16-10-6 50Z" fill="#7ed492"/><circle cx="126" cy="74" r="24" fill="#ff7a5c"/>` +
    `<path d="M126 52q2-12 12-15" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><rect x="30" y="82" width="140" height="24" rx="10" fill="#fff"/>` +
    `<path d="M42 112h116l-11 46a16 16 0 0 1-16 12H69a16 16 0 0 1-16-12Z" fill="#fff"/>${smile(130)}`],
};

const root = join(dirname(import.meta.filename), "..");
const out = join(root, "assets/art");

export function drawAll(iconFolder) {
  const { icons } = JSON.parse(readFileSync(join(iconFolder, "icons.json"), "utf8"));
  // Indian kitchens use red onions.
  ART.onion = () => icons.onion.body.replaceAll("#d3883e", "#7d2350").replaceAll("#f3ad61", "#d0628f").replaceAll("#e19747", "#b04876");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const draw = (name, art, size = 32) => {
    const body = (typeof art === "string" ? icons[art].body : art()).replace("MOSQUITO", icons.mosquito.body);
    writeFileSync(join(out, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${body.replace(/(\d\.\d*?[1-9])0+(?=\D)/g, "$1")}</svg>\n`);
  };
  for (const [key, art] of Object.entries(ART)) draw(key, art);
  for (const [category, art] of Object.entries(CATEGORY_ART)) draw(`category-${category.toLowerCase().replace(" ", "-")}`, art);
  FACES.forEach((face, i) => draw(`face-${i}`, face));
  for (const [name, [size, body]] of Object.entries(BRAND)) draw(name, () => body, size);
  return readdirSync(out).map((file) => file.slice(0, -4));
}

if (process.argv[1] === import.meta.filename) console.log(`${drawAll(process.argv[2]).length} pictures drawn`);
