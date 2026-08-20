#!/usr/bin/env node
// 글자 → SVG path 변환기.
// 사용법: node tools/convertToPath.js ["문구" [크기px]]
// 기본값: "cherish" 240px
// 출력: assets/cherish.path.js → window.CHERISH

"use strict";

const fs = require("fs");
const path = require("path");
const opentype = require("opentype.js");

const TEXT = process.argv[2] || "cherish";
const SIZE = Number(process.argv[3]) || 240;
const FONT_PATH = path.join(__dirname, "fonts", "cormorant-garamond-latin-300-italic.woff");
const OUT_PATH = path.join(__dirname, "..", "assets", "cherish.path.js");
const SAMPLE_STEPS = 24;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function dist(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function cubicPoint(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
    y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
  };
}

function quadPoint(p0, p1, p2, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

// opentype.js Path.toPathData()는 부동소수점 근사값이 지수 표기(예: 3e-15)로 나올 때
// 내부 반올림 로직이 깨져 "NaN"을 문자열에 그대로 섞어 넣는 버그가 있다.
// 좌표를 직접 반올림해 문자열화하는 편이 안전하다.
function fmt(n) {
  return String(round2(n));
}

function pathDataToString(commands) {
  const parts = [];
  for (const cmd of commands) {
    switch (cmd.type) {
      case "M":
        parts.push(`M${fmt(cmd.x)} ${fmt(cmd.y)}`);
        break;
      case "L":
        parts.push(`L${fmt(cmd.x)} ${fmt(cmd.y)}`);
        break;
      case "C":
        parts.push(`C${fmt(cmd.x1)} ${fmt(cmd.y1)} ${fmt(cmd.x2)} ${fmt(cmd.y2)} ${fmt(cmd.x)} ${fmt(cmd.y)}`);
        break;
      case "Q":
        parts.push(`Q${fmt(cmd.x1)} ${fmt(cmd.y1)} ${fmt(cmd.x)} ${fmt(cmd.y)}`);
        break;
      case "Z":
        parts.push("Z");
        break;
    }
  }
  return parts.join("");
}

// opentype.js는 getTotalLength()를 제공하지 않으므로(브라우저 SVG DOM 전용 메서드),
// 곡선을 잘게 나눠 선분 길이를 더하는 방식으로 근사한다.
// 실제 애니메이션에서는 브라우저가 만든 <path>의 getTotalLength()를 다시 재서 쓴다 (연출 시퀀스 0ms 단계).
function estimateLength(commands) {
  let length = 0;
  let cur = { x: 0, y: 0 };
  let start = { x: 0, y: 0 };

  for (const cmd of commands) {
    if (cmd.type === "M") {
      cur = { x: cmd.x, y: cmd.y };
      start = cur;
    } else if (cmd.type === "L") {
      const next = { x: cmd.x, y: cmd.y };
      length += dist(cur, next);
      cur = next;
    } else if (cmd.type === "C") {
      const p1 = { x: cmd.x1, y: cmd.y1 };
      const p2 = { x: cmd.x2, y: cmd.y2 };
      const p3 = { x: cmd.x, y: cmd.y };
      let prev = cur;
      for (let i = 1; i <= SAMPLE_STEPS; i++) {
        const pt = cubicPoint(cur, p1, p2, p3, i / SAMPLE_STEPS);
        length += dist(prev, pt);
        prev = pt;
      }
      cur = p3;
    } else if (cmd.type === "Q") {
      const p1 = { x: cmd.x1, y: cmd.y1 };
      const p2 = { x: cmd.x, y: cmd.y };
      let prev = cur;
      for (let i = 1; i <= SAMPLE_STEPS; i++) {
        const pt = quadPoint(cur, p1, p2, i / SAMPLE_STEPS);
        length += dist(prev, pt);
        prev = pt;
      }
      cur = p2;
    } else if (cmd.type === "Z") {
      length += dist(cur, start);
      cur = start;
    }
  }
  return length;
}

async function main() {
  if (!fs.existsSync(FONT_PATH)) {
    console.error(`폰트 파일을 찾을 수 없습니다: ${FONT_PATH}`);
    process.exit(1);
  }

  const buffer = fs.readFileSync(FONT_PATH);
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  const font = opentype.parse(arrayBuffer);

  let x = 0;
  const y = 0;
  const letters = [];
  let bx1 = Infinity, by1 = Infinity, bx2 = -Infinity, by2 = -Infinity;

  for (const ch of TEXT) {
    if (ch === " ") {
      const space = font.charToGlyph(" ");
      x += space.advanceWidth * (SIZE / font.unitsPerEm);
      continue;
    }

    const glyph = font.charToGlyph(ch);
    const glyphPath = glyph.getPath(x, y, SIZE);
    const d = pathDataToString(glyphPath.commands);
    const length = round2(estimateLength(glyphPath.commands));
    const box = glyphPath.getBoundingBox();

    if (isFinite(box.x1)) {
      bx1 = Math.min(bx1, box.x1);
      by1 = Math.min(by1, box.y1);
      bx2 = Math.max(bx2, box.x2);
      by2 = Math.max(by2, box.y2);
    }

    letters.push({ ch, d, length });
    x += glyph.advanceWidth * (SIZE / font.unitsPerEm);
  }

  const pad = SIZE * 0.06;
  const vbX = round2(bx1 - pad);
  const vbY = round2(by1 - pad);
  const vbW = round2(bx2 - bx1 + pad * 2);
  const vbH = round2(by2 - by1 + pad * 2);

  const result = {
    text: TEXT,
    viewBox: `${vbX} ${vbY} ${vbW} ${vbH}`,
    letters,
    d: letters.map((l) => l.d).join(" "),
    ratio: round2(vbW / vbH),
  };

  const banner = "// 자동 생성 파일 — node tools/convertToPath.js 로 재생성한다. 직접 수정하지 않는다.\n";
  const content = `${banner}window.CHERISH = ${JSON.stringify(result, null, 2)};\n`;

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, content, "utf8");

  const sizeKB = (Buffer.byteLength(content, "utf8") / 1024).toFixed(1);
  console.log(`assets/cherish.path.js 생성 완료 — "${TEXT}" ${SIZE}px (${sizeKB}KB)`);
  console.log(`  viewBox: ${result.viewBox}`);
  console.log(`  글자: ${letters.map((l) => l.ch).join(" ")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
