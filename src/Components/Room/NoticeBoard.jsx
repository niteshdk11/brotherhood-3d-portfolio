import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";
import { portfolios } from "./portfolioData";
import { playBoardRubSound } from "./RoomAudio";

// Exact Whiteboard enamel front surface bounds in room coordinates (from Whiteboard.glb).
export const BOARD_CENTER = [0.55, 1.98, -1.202];
export const BOARD_WIDTH = 1.266;
export const BOARD_HEIGHT = 0.826;

const BOARD_W = 2400;
const BOARD_H = 1566;
const IS_MOBILE_DEVICE = typeof window !== "undefined" && window.innerWidth < 768;
const CANVAS_SCALE = IS_MOBILE_DEVICE ? 0.65 : 0.9;
const TEX_W = Math.round(BOARD_W * CANVAS_SCALE);
const TEX_H = Math.round(BOARD_H * CANVAS_SCALE);
const MASK_W = IS_MOBILE_DEVICE ? 360 : 520;
const MASK_H = Math.round((MASK_W * BOARD_H) / BOARD_W);
const MARKER_FONT = "'Kalam', 'Patrick Hand', 'Segoe Print', 'Bradley Hand', cursive";
const BLACK_INK = "#181a20";
const BLACK_SOFT = "#2a2e37";
const BLUE_INK = "#1644b5";
const BLUE_DARK = "#113388";

// UV rectangle (0..1, origin bottom-left) for the hand-drawn Rakesh/Nitesh switch box
const SWITCH_BOX_UV = { uMin: 0.54, uMax: 0.96, vMin: 0.032, vMax: 0.112 };

function sketchLine(ctx, x1, y1, x2, y2, color, width = 4.2, wobble = 2.0) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const steps = Math.max(4, Math.round(Math.hypot(x2 - x1, y2 - y1) / 48));
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const x = x1 + (x2 - x1) * f;
    const y = y1 + (y2 - y1) * f;
    const jitter = i === 0 || i === steps ? 0 : Math.sin(i * 2.9 + x1 * 0.02 + y1 * 0.02) * wobble;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x + jitter * 0.35, y + jitter);
  }
  ctx.stroke();
  ctx.restore();
}

function sketchBox(ctx, x, y, w, h, color, width = 4) {
  sketchLine(ctx, x, y, x + w, y + 1, color, width, 1.5);
  sketchLine(ctx, x + w, y, x + w - 1, y + h, color, width, 1.5);
  sketchLine(ctx, x + w, y + h, x, y + h - 1, color, width, 1.5);
  sketchLine(ctx, x, y + h, x + 1, y, color, width, 1.5);
}

function drawHeading(ctx, text, x, y, width) {
  ctx.save();
  ctx.fillStyle = BLUE_INK;
  ctx.font = `700 38px ${MARKER_FONT}`;
  ctx.fillText(text, x, y);
  const tw = Math.min(width, ctx.measureText(text).width + 16);
  sketchLine(ctx, x - 2, y + 9, x + tw, y + 8, BLUE_INK, 4.2, 1.5);
  sketchLine(ctx, x + 4, y + 16, x + tw * 0.76, y + 15, "rgba(22, 68, 181, 0.42)", 2.2, 1.1);
  ctx.restore();
}

function wrapMarkerText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = text.split(" ");
  let line = "";
  let count = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + count * lineHeight);
      line = words[i];
      count++;
      if (count >= maxLines - 1) {
        let rest = words.slice(i).join(" ");
        while (ctx.measureText(rest + "…").width > maxWidth && rest.length > 4) {
          rest = rest.slice(0, -1);
        }
        ctx.fillText(rest, x, y + count * lineHeight);
        return y + (count + 1) * lineHeight;
      }
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + count * lineHeight);
    count++;
  }
  return y + count * lineHeight;
}

function makeGrayscalePhoto(img, size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = Math.max(size / iw, size / ih) * 1.16;
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (size - dw) / 2;
  const dy = (size - dh) * 0.30;
  g.drawImage(img, dx, dy, dw, dh);

  const imgData = g.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.18 + 132));
    d[i] = d[i + 1] = d[i + 2] = contrasted;
  }
  g.putImageData(imgData, 0, 0);
  return c;
}

function drawPinnedBWPhoto(ctx, x, y, w, h, photoImg, initials) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-0.025);

  ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
  ctx.fillRect(-w / 2 + 8, -h / 2 + 10, w, h);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.18)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);

  const pad = 13;
  const bottomPad = 22;
  const iw = w - pad * 2;
  const ih = h - pad - bottomPad;

  if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
    const bw = makeGrayscalePhoto(photoImg, Math.max(iw, ih));
    ctx.drawImage(bw, -w / 2 + pad, -h / 2 + pad, iw, ih);
  } else {
    const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    grad.addColorStop(0, "#27272a");
    grad.addColorStop(1, "#52525b");
    ctx.fillStyle = grad;
    ctx.fillRect(-w / 2 + pad, -h / 2 + pad, iw, ih);
    ctx.fillStyle = "#f4f4f5";
    ctx.font = `700 82px ${MARKER_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials || "RK", 0, -6);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  // Realistic whiteboard magnet button holding the photo
  ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
  ctx.beginPath();
  ctx.arc(3, -h / 2 + 6, 16, 0, Math.PI * 2);
  ctx.fill();
  const mag = ctx.createRadialGradient(-4, -h / 2 - 4, 3, 0, -h / 2 + 2, 16);
  mag.addColorStop(0, "#3b82f6");
  mag.addColorStop(1, "#1e3a8a");
  ctx.fillStyle = mag;
  ctx.beginPath();
  ctx.arc(0, -h / 2 + 2, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCleanEnamel(ctx, W, H, hazy = false) {
  const bg = ctx.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, "#f9fafb");
  bg.addColorStop(0.55, "#f2f4f7");
  bg.addColorStop(1, "#ebeff3");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const smudge1 = ctx.createRadialGradient(W * 0.26, H * 0.22, 20, W * 0.26, H * 0.22, 420);
  smudge1.addColorStop(0, "rgba(255, 255, 255, 0.55)");
  smudge1.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = smudge1;
  ctx.fillRect(0, 0, W, H);

  if (hazy) {
    // Subtle freshly-rubbed dry-erase chalky streaks
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const sy = 90 + i * 105;
      const g = ctx.createLinearGradient(120, sy, W - 120, sy + 20);
      g.addColorStop(0, "rgba(30, 58, 138, 0)");
      g.addColorStop(0.5, i % 2 === 0 ? "rgba(30, 58, 138, 0.045)" : "rgba(24, 24, 27, 0.04)");
      g.addColorStop(1, "rgba(30, 58, 138, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(100, sy, W - 200, 44);
    }
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(15, 23, 42, 0.08)";
  ctx.lineWidth = 14;
  ctx.strokeRect(0, 0, W, H);
}

function drawWhiteboardCanvas(canvas, data, photoImg) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext("2d");

  drawCleanEnamel(ctx, W, H, false);

  // HEADER
  const padX = 76;
  const topY = 46;
  drawPinnedBWPhoto(ctx, padX, topY, 224, 252, photoImg, data.initials);

  const hx = padX + 266;
  ctx.fillStyle = BLACK_INK;
  ctx.font = `700 76px ${MARKER_FONT}`;
  ctx.fillText(data.name, hx, topY + 76);
  const nameW = ctx.measureText(data.name).width;
  sketchLine(ctx, hx, topY + 92, hx + Math.min(nameW + 26, 940), topY + 89, BLUE_INK, 5.5, 2.0);

  ctx.fillStyle = BLUE_INK;
  ctx.font = `700 37px ${MARKER_FONT}`;
  ctx.fillText(data.role, hx, topY + 144);

  ctx.fillStyle = BLACK_SOFT;
  ctx.font = `400 29px ${MARKER_FONT}`;
  ctx.fillText(data.location, hx, topY + 188);

  ctx.fillStyle = BLUE_DARK;
  ctx.font = `400 27px ${MARKER_FONT}`;
  ctx.fillText(data.contactLine || "", hx, topY + 232);

  const divY = 330;
  sketchLine(ctx, padX - 8, divY, W - padX + 8, divY + 2, "rgba(24, 26, 32, 0.36)", 3.8, 2.3);

  // TWO-COLUMN SPLIT
  const splitX = Math.round(W * 0.515);
  sketchLine(ctx, splitX, divY + 18, splitX - 2, H - 48, "rgba(22, 68, 181, 0.28)", 3.4, 2.2);

  const leftX = padX;
  const leftW = splitX - padX - 46;
  const rightX = splitX + 46;
  const rightW = W - padX - rightX;

  // --- BODY COLUMNS ---
  if (data.id === "Rakesh") {
    // LEFT COLUMN (Rakesh: About Me + Skills & Interests + Social Presence)
    let ly = divY + 58;
    drawHeading(ctx, "ABOUT ME", leftX, ly, leftW);
    ly += 52;
    ctx.fillStyle = BLACK_INK;
    ctx.font = `400 31px ${MARKER_FONT}`;
    ly = wrapMarkerText(ctx, data.about, leftX, ly, leftW, 42, 5);
    if (data.aboutMore) {
      ly += 18;
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 30px ${MARKER_FONT}`;
      ly = wrapMarkerText(ctx, data.aboutMore, leftX, ly, leftW, 41, 3);
    }

    ly += 42;
    drawHeading(ctx, "SKILLS & INTERESTS", leftX, ly, leftW);
    ly += 52;
    const skillColW = (leftW - 24) / 2;
    ctx.font = `700 28px ${MARKER_FONT}`;
    data.skills.forEach((skill, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = leftX + col * (skillColW + 24);
      const sy = ly + row * 46;
      ctx.fillStyle = BLUE_INK;
      ctx.fillText("→", sx, sy);
      ctx.fillStyle = BLACK_INK;
      ctx.fillText(skill, sx + 34, sy);
    });
    ly += Math.ceil(data.skills.length / 2) * 46 + 34;

    drawHeading(ctx, "SOCIAL PRESENCE", leftX, ly, leftW);
    ly += 48;
    ctx.fillStyle = BLUE_DARK;
    ctx.font = `700 26px ${MARKER_FONT}`;
    for (const line of data.socialPresence || []) {
      ctx.fillText("• " + line, leftX, ly);
      ly += 38;
    }

    // RIGHT COLUMN (Rakesh: Achievements + Brand Collaborations + Business & Entrepreneurship)
    let ry = divY + 58;
    drawHeading(ctx, "ACHIEVEMENTS", rightX, ry, rightW);
    ry += 56;
    for (const ach of data.achievements || []) {
      ctx.fillStyle = BLACK_INK;
      ctx.font = `700 33px ${MARKER_FONT}`;
      ctx.fillText("★ " + ach.title, rightX, ry);
      ry += 40;
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 30px ${MARKER_FONT}`;
      ry = wrapMarkerText(ctx, ach.detail, rightX + 34, ry, rightW - 34, 40, 2);
      ry += 10;
      ctx.fillStyle = BLUE_INK;
      ctx.font = `700 27px ${MARKER_FONT}`;
      ctx.fillText("Official Website: " + ach.site, rightX + 34, ry);
      ry += 54;
    }

    drawHeading(ctx, "BRAND COLLABORATIONS", rightX, ry, rightW);
    ry += 54;
    if (data.collaborations) {
      ctx.fillStyle = BLACK_INK;
      ctx.font = `700 33px ${MARKER_FONT}`;
      ctx.fillText("• " + data.collaborations.brands.join("     • "), rightX, ry);
      ry += 42;
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 29px ${MARKER_FONT}`;
      ry = wrapMarkerText(ctx, data.collaborations.note, rightX + 24, ry, rightW - 24, 39, 3);
      ry += 46;
    }

    drawHeading(ctx, "BUSINESS & ENTREPRENEURSHIP", rightX, ry, rightW);
    ry += 54;
    if (data.business) {
      ctx.fillStyle = BLACK_INK;
      ctx.font = `700 34px ${MARKER_FONT}`;
      const bizLabel = "• " + data.business.name;
      ctx.fillText(bizLabel, rightX, ry);
      const bizW = ctx.measureText(bizLabel).width;
      ctx.fillStyle = BLUE_INK;
      ctx.font = `700 29px ${MARKER_FONT}`;
      ctx.fillText("  —  " + data.business.site, rightX + bizW + 8, ry);
      ry += 42;
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 29px ${MARKER_FONT}`;
      wrapMarkerText(ctx, data.business.description, rightX + 24, ry, rightW - 24, 39, 3);
    }
  } else {
    // --- LEFT COLUMN (Nitesh) ---
    let ly = divY + 56;
    drawHeading(ctx, "ABOUT", leftX, ly, leftW);
    ly += 48;
    ctx.fillStyle = BLACK_INK;
    ctx.font = `400 30px ${MARKER_FONT}`;
    ly = wrapMarkerText(ctx, data.about, leftX, ly, leftW, 39, 3);

    ly += 34;
    drawHeading(ctx, "WHAT HE ACTUALLY DOES", leftX, ly, leftW);
    ly += 50;
    for (const item of data.whatIDo.slice(0, 4)) {
      ctx.fillStyle = BLUE_INK;
      ctx.font = `700 30px ${MARKER_FONT}`;
      ctx.fillText("→  " + item.title, leftX, ly);
      ly += 33;
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 26px ${MARKER_FONT}`;
      ly = wrapMarkerText(ctx, item.detail, leftX + 38, ly, leftW - 38, 33, 2);
      ly += 16;
    }

    // FEATURED PROJECTS (compact 2-column marker grid)
    ly += 14;
    drawHeading(ctx, "FEATURED PROJECTS", leftX, ly, leftW);
    ly += 48;
    const projColW = (leftW - 26) / 2;
    const projs = data.projects.slice(0, 6);
    const rows = Math.ceil(projs.length / 2);
    for (let i = 0; i < projs.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const px = leftX + col * (projColW + 26);
      const py = ly + row * 72;
      ctx.fillStyle = BLUE_INK;
      ctx.font = `700 27px ${MARKER_FONT}`;
      ctx.fillText("★ " + projs[i].name, px, py);
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 23px ${MARKER_FONT}`;
      wrapMarkerText(ctx, projs[i].description, px + 26, py + 28, projColW - 26, 26, 1);
    }
    ly += rows * 72 + 12;

    // SKILLS & STACK
    ly = Math.max(ly, H - 188);
    drawHeading(ctx, "SKILLS & STACK", leftX, ly, leftW);
    ly += 46;
    ctx.fillStyle = BLACK_INK;
    ctx.font = `700 27px ${MARKER_FONT}`;
    wrapMarkerText(ctx, data.skills.join("  •  "), leftX, ly, leftW, 38, 3);

    // --- RIGHT COLUMN (Nitesh) ---
    let ry = divY + 56;
    drawHeading(ctx, "EXPERIENCE", rightX, ry, rightW);
    ry += 50;
    for (const exp of data.experience.slice(0, 4)) {
      ctx.fillStyle = BLACK_INK;
      ctx.font = `700 30px ${MARKER_FONT}`;
      ctx.fillText("• " + exp.role, rightX, ry);
      ry += 32;
      ctx.fillStyle = BLUE_INK;
      ctx.font = `700 25px ${MARKER_FONT}`;
      ctx.fillText(`${exp.org}  (${exp.period})`, rightX + 24, ry);
      ry += 32;
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 25px ${MARKER_FONT}`;
      ry = wrapMarkerText(ctx, exp.summary, rightX + 24, ry, rightW - 24, 32, 2);
      ry += 22;
    }

    if (data.blogsLine && ry < H - 270) {
      ry += 10;
      drawHeading(ctx, "TECHNICAL WRITING & BLOGS", rightX, ry, rightW);
      ry += 46;
      ctx.fillStyle = BLACK_SOFT;
      ctx.font = `400 25px ${MARKER_FONT}`;
      wrapMarkerText(ctx, data.blogsLine, rightX, ry, rightW, 34, 2);
    }
  }

  // HAND-DRAWN BLUE MARKER SWITCH BOX
  const bx = Math.round(W * SWITCH_BOX_UV.uMin);
  const bw = Math.round(W * (SWITCH_BOX_UV.uMax - SWITCH_BOX_UV.uMin));
  const by = Math.round(H * (1 - SWITCH_BOX_UV.vMax));
  const bh = Math.round(H * (SWITCH_BOX_UV.vMax - SWITCH_BOX_UV.vMin));
  ctx.fillStyle = "rgba(22, 68, 181, 0.055)";
  ctx.fillRect(bx, by, bw, bh);
  sketchBox(ctx, bx, by, bw, bh, BLUE_INK, 4.8);
  ctx.fillStyle = BLUE_INK;
  ctx.font = `700 35px ${MARKER_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cta = data.switchTo === "Rakesh" ? "→ View Rakesh's Portfolio" : "← Back to Nitesh's Portfolio";
  ctx.fillText(cta, bx + bw / 2, by + bh / 2 + 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

// Draw a realistic 3D-shaded whiteboard felt duster rubbing across the board
function drawDuster(ctx, x, y, angle) {
  const dw = 290;
  const dh = 138;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft contact shadow onto the whiteboard
  ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
  ctx.beginPath();
  ctx.roundRect(-dw / 2 + 16, -dh / 2 + 18, dw, dh, 24);
  ctx.fill();

  // Bottom dark-grey felt wiping pad peeking out
  ctx.fillStyle = "#3f4451";
  ctx.beginPath();
  ctx.roundRect(-dw / 2 - 4, -dh / 2 + 10, dw + 8, dh - 4, 20);
  ctx.fill();

  // Main wooden/navy ergonomic duster handle body
  const body = ctx.createLinearGradient(0, -dh / 2, 0, dh / 2);
  body.addColorStop(0, "#2c3650");
  body.addColorStop(0.5, "#1b2338");
  body.addColorStop(1, "#111726");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-dw / 2, -dh / 2, dw, dh - 14, 22);
  ctx.fill();

  // Grip highlight strip
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.beginPath();
  ctx.roundRect(-dw / 2 + 22, -dh / 2 + 14, dw - 44, 24, 12);
  ctx.fill();

  // Subtle grip grooves
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 4;
  for (let gx = -56; gx <= 56; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, -14);
    ctx.lineTo(gx, 24);
    ctx.stroke();
  }

  ctx.restore();
}

// Compute sweeping 5-pass zigzag duster coordinates across the whiteboard for p in [0, 1]
function dusterPath(p) {
  const passes = 5;
  const scaled = Math.min(passes - 0.0001, Math.max(0, p * passes));
  const row = Math.floor(scaled);
  const f = scaled - row;
  const dir = row % 2 === 0 ? 1 : -1;
  const x = dir > 0 ? -120 + f * (BOARD_W + 240) : BOARD_W + 120 - f * (BOARD_W + 240);
  const baseY = 165 + (row + f * 0.25) * ((BOARD_H - 280) / passes);
  const wobbleY = Math.sin(p * Math.PI * 18) * 44;
  const angle = dir * 0.14 + Math.cos(p * Math.PI * 18) * 0.08;
  return { x, y: baseY + wobbleY, angle };
}

export function NoticeBoardPlane({ owner = "Nitesh", lights, onOpenBoard, onSwitchOwner, inBoard }) {
  const { gl, invalidate } = useThree();
  const [photoImg, setPhotoImg] = useState(null);
  const [fontTick, setFontTick] = useState(0);

  // Offscreen cached boards + rubbing mask (scaled cleanly for fast GPU uploads & mobile VRAM)
  const buffers = useMemo(() => {
    const make = (w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    };
    return {
      display: make(TEX_W, TEX_H),
      Nitesh: make(TEX_W, TEX_H),
      Rakesh: make(TEX_W, TEX_H),
      clean: make(TEX_W, TEX_H),
      mask: make(MASK_W, MASK_H),
      maskedClean: make(MASK_W, MASK_H),
    };
  }, []);

  const texture = useMemo(() => {
    const tex = new CanvasTexture(buffers.display);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.anisotropy = Math.min(IS_MOBILE_DEVICE ? 4 : 8, gl.capabilities.getMaxAnisotropy?.() || 4);
    return tex;
  }, [gl, buffers]);

  const wipeRef = useRef({
    active: false,
    from: "Nitesh",
    to: owner,
    startAt: 0,
    lastPt: null,
  });
  const currentOwnerRef = useRef(owner);

  // Re-draw crisp marker handwriting once Google Font finishes loading
  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontTick((n) => n + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Load Nitesh's photo once
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (active) setPhotoImg(img);
    };
    img.src = portfolios.Nitesh.photo;
    return () => {
      active = false;
    };
  }, []);

  // Render pre-baked boards whenever photo or font updates
  useEffect(() => {
    const renderLogical = (canvas, fn) => {
      const c = canvas.getContext("2d");
      c.save();
      c.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
      fn(c);
      c.restore();
    };
    renderLogical(buffers.clean, (c) => drawCleanEnamel(c, BOARD_W, BOARD_H, true));
    renderLogical(buffers.Nitesh, () => drawWhiteboardCanvas({ width: BOARD_W, height: BOARD_H, getContext: () => buffers.Nitesh.getContext("2d") }, portfolios.Nitesh, photoImg));
    renderLogical(buffers.Rakesh, () => drawWhiteboardCanvas({ width: BOARD_W, height: BOARD_H, getContext: () => buffers.Rakesh.getContext("2d") }, portfolios.Rakesh, null));
    if (!wipeRef.current.active) {
      const ctx = buffers.display.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(buffers[currentOwnerRef.current] || buffers.Nitesh, 0, 0);
      texture.needsUpdate = true;
      invalidate();
    }
  }, [buffers, photoImg, fontTick, texture, invalidate]);

  // Trigger realistic whiteboard duster rubbing animation + rubbing sound whenever owner switches!
  useEffect(() => {
    if (owner === currentOwnerRef.current) return;
    const prev = currentOwnerRef.current;
    currentOwnerRef.current = owner;
    const mctx = buffers.mask.getContext("2d");
    mctx.clearRect(0, 0, MASK_W, MASK_H);
    wipeRef.current = {
      active: true,
      from: prev,
      to: owner,
      startAt: performance.now(),
      lastPt: null,
    };
    if (inBoard) {
      playBoardRubSound(0.86);
    }
    invalidate();
  }, [owner, buffers, inBoard, invalidate]);

  // Animate the whiteboard duster wiping clean & revealing the next portfolio
  useFrame(() => {
    const w = wipeRef.current;
    if (!w.active) return;

    const duration = 1.25;
    const elapsed = (performance.now() - w.startAt) / 1000;
    const p = Math.min(1, elapsed / duration);
    const ctx = buffers.display.getContext("2d");

    if (p < 0.68) {
      // Phase 1: Rubbing the board clean with felt duster
      const eraseP = p / 0.68;
      const pt = dusterPath(eraseP);

      // Stamp wide soft felt erase stroke onto mask
      const mctx = buffers.mask.getContext("2d");
      const sx = MASK_W / BOARD_W;
      const sy = MASK_H / BOARD_H;
      mctx.save();
      mctx.strokeStyle = "#ffffff";
      mctx.fillStyle = "#ffffff";
      mctx.lineCap = "round";
      mctx.lineJoin = "round";
      mctx.lineWidth = 365 * sy;
      if (w.lastPt) {
        mctx.beginPath();
        mctx.moveTo(w.lastPt.x * sx, w.lastPt.y * sy);
        mctx.lineTo(pt.x * sx, pt.y * sy);
        mctx.stroke();
      } else {
        mctx.beginPath();
        mctx.arc(pt.x * sx, pt.y * sy, 185 * sy, 0, Math.PI * 2);
        mctx.fill();
      }
      mctx.restore();
      w.lastPt = pt;

      // Mask clean hazy enamel by rubbed trail
      const mc = buffers.maskedClean.getContext("2d");
      mc.globalCompositeOperation = "copy";
      mc.drawImage(buffers.mask, 0, 0);
      mc.globalCompositeOperation = "source-in";
      mc.drawImage(buffers.clean, 0, 0, MASK_W, MASK_H);
      mc.globalCompositeOperation = "source-over";

      // Composite previous writing + rubbed enamel + duster
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(buffers[w.from] || buffers.Nitesh, 0, 0);
      ctx.drawImage(buffers.maskedClean, 0, 0, TEX_W, TEX_H);
      ctx.save();
      ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
      drawDuster(ctx, pt.x, pt.y, pt.angle);
      ctx.restore();
    } else if (p < 1) {
      // Phase 2: Duster exits & fresh marker portfolio smoothly appears on the wiped board
      const revealP = (p - 0.68) / 0.32;
      const eased = revealP * revealP * (3 - 2 * revealP);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(buffers.clean, 0, 0);
      ctx.save();
      ctx.globalAlpha = eased;
      ctx.drawImage(buffers[w.to] || buffers.Nitesh, 0, 0);
      ctx.restore();

      // Slide duster off-board cleanly
      if (revealP < 0.35) {
        const exitF = revealP / 0.35;
        const endPt = dusterPath(1);
        ctx.save();
        ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
        drawDuster(ctx, endPt.x + exitF * 380, endPt.y + exitF * 40, endPt.angle);
        ctx.restore();
      }
    } else {
      // Finished: render crisp final board
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(buffers[w.to] || buffers.Nitesh, 0, 0);
      w.active = false;
    }

    texture.needsUpdate = true;
    invalidate();
  });

  useEffect(() => () => texture.dispose(), [texture]);

  const data = portfolios[owner] || portfolios.Nitesh;

  return (
    <mesh
      name="NoticeBoardDisplay"
      position={BOARD_CENTER}
      onClick={(e) => {
        if (e.delta > 4) return;
        e.stopPropagation();
        if (inBoard && e.uv && onSwitchOwner) {
          const { x: u, y: v } = e.uv;
          if (
            u >= SWITCH_BOX_UV.uMin &&
            u <= SWITCH_BOX_UV.uMax &&
            v >= SWITCH_BOX_UV.vMin &&
            v <= SWITCH_BOX_UV.vMax
          ) {
            onSwitchOwner(data.switchTo);
            return;
          }
        }
        if (!inBoard && onOpenBoard) {
          onOpenBoard();
        }
      }}
    >
      <planeGeometry args={[BOARD_WIDTH, BOARD_HEIGHT]} />
      <meshStandardMaterial
        map={texture}
        emissiveMap={texture}
        emissive="#ffffff"
        emissiveIntensity={lights?.on ? 0.38 : 0.18}
        roughness={0.32}
        metalness={0.03}
      />
    </mesh>
  );
}
