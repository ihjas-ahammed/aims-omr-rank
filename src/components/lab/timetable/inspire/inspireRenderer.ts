import { roundRectPath } from '../../study-day-poster/posterRenderer';
import { setLetterSpacing } from '../../study-day-poster/biology/biologyPosterRenderer';
import type { InspireSession } from './sessions';

export const CARD_W = 1080;
export const CARD_H = 1350;
export const CARD_SCALE = 2;

// Taken from the Inspire Academy logo: its blue, its white, and one tint between them.
export const INSPIRE_BLUE = '#263e7e';
const WHITE = '#ffffff';
const TINT = '#8fa3d6';

const FONT = "'Lexend', 'Montserrat', sans-serif";
export const INSPIRE_FONT_STYLESHEET = 'https://fonts.googleapis.com/css2?family=Lexend:wght@500;600;700;800&display=swap';
export const INSPIRE_FONT_REQUESTS = ['500 20px Lexend', '600 20px Lexend', '700 20px Lexend', '800 20px Lexend'];

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// 24 x 24 icons, the same shapes as PosterCardIcon.
const ICONS: Record<string, string> = {
  chemistry:
    'M19.8 18.4L14 9V4h1V2H9v2h1v5l-5.8 9.4C3.4 19.8 4.4 22 6.2 22h11.6c1.8 0 2.8-2.2 2-3.6zM7 19l3.5-5.6h3L17 19H7z',
  biology:
    'M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z',
  physics:
    'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM4 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM20 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6.34 4.74a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM17.66 4.74a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM6.34 16.06a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM17.66 16.06a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z',
  book: 'M21 5c-1.11-.35-2.33-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z',
  clock:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z'
};

const iconFor = (subject: string) => {
  const s = subject.toLowerCase();
  if (/math/.test(s)) return 'maths';
  if (/chem/.test(s)) return 'chemistry';
  if (/phys/.test(s)) return 'physics';
  if (/bio|bota|zoo/.test(s)) return 'biology';
  return 'book';
};

function drawIcon(ctx: CanvasRenderingContext2D, name: string, cx: number, cy: number, size: number, color: string) {
  ctx.save();
  if (name === 'maths') {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = size * 0.095;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.48, cy + size * 0.06);
    ctx.lineTo(cx - size * 0.36, cy);
    ctx.lineTo(cx - size * 0.19, cy + size * 0.38);
    ctx.lineTo(cx + size * 0.02, cy - size * 0.4);
    ctx.lineTo(cx + size * 0.5, cy - size * 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + size * 0.12, cy - size * 0.1);
    ctx.lineTo(cx + size * 0.42, cy + size * 0.36);
    ctx.moveTo(cx + size * 0.42, cy - size * 0.1);
    ctx.lineTo(cx + size * 0.12, cy + size * 0.36);
    ctx.stroke();
  } else {
    ctx.translate(cx - size / 2, cy - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(ICONS[name] ?? ICONS.book), 'evenodd');
  }
  ctx.restore();
}

/** Largest size at or below `size` at which the text is no wider than `maxW`. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxW: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const w = ctx.measureText(text).width;
  const s = w > maxW ? Math.floor((size * maxW) / w) : size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  return s;
}

// The raised arms of the logo's figure. The sheet below them is its body, the date disc its head.
function armsPath(ctx: CanvasRenderingContext2D, tip: number, neck: number) {
  const c = CARD_W / 2;
  const elbowX = c * 0.8;
  const elbowY = tip + (neck - tip) * 0.42;
  const joinX = c - 34;
  const joinY = neck - 26;
  // One curve joins the arms, along the direction in which they arrive, so there is no kink.
  const joinDip = joinY + ((joinY - elbowY) / (joinX - elbowX)) * (c - joinX);
  ctx.beginPath();
  ctx.moveTo(0, tip);
  ctx.bezierCurveTo(c * 0.42, tip + 16, elbowX, elbowY, joinX, joinY);
  ctx.quadraticCurveTo(c, joinDip, CARD_W - joinX, joinY);
  ctx.bezierCurveTo(CARD_W - elbowX, elbowY, CARD_W - c * 0.42, tip + 16, CARD_W, tip);
  ctx.lineTo(CARD_W, CARD_H);
  ctx.lineTo(0, CARD_H);
  ctx.closePath();
}

export function renderInspireCard(canvas: HTMLCanvasElement, s: InspireSession, logo: HTMLImageElement | null) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c = CARD_W / 2;

  ctx.save();
  ctx.setTransform(CARD_SCALE, 0, 0, CARD_SCALE, 0, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INSPIRE_BLUE;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  if (logo) {
    const w = 440;
    ctx.drawImage(logo, c - w / 2, 58, w, (logo.height * w) / logo.width);
  }

  // Title
  ctx.textAlign = 'center';
  ctx.fillStyle = WHITE;
  fit(ctx, s.title, 800, 124, 920);
  ctx.fillText(s.title, c, 376);
  if (!/time\s*table/i.test(s.title)) {
    ctx.font = `600 38px ${FONT}`;
    ctx.fillStyle = TINT;
    setLetterSpacing(ctx, 12);
    ctx.fillText('TIME TABLE', c + 6, 440);
    setLetterSpacing(ctx, 0);
  }

  // Arms, then the sheet
  ctx.fillStyle = TINT;
  armsPath(ctx, 520, 812);
  ctx.fill();
  ctx.fillStyle = WHITE;
  armsPath(ctx, 566, 832);
  ctx.fill();

  // Date disc
  const [y, m, d] = s.date.split('-');
  if (d) {
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(c, 598, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INSPIRE_BLUE;
    ctx.font = `800 108px ${FONT}`;
    ctx.fillText(String(Number(d)), c, 618);
    ctx.font = `700 31px ${FONT}`;
    ctx.fillText(`${MONTHS[Number(m) - 1]} ${y}`, c, 664);
  }

  // Class and medium
  const cls = [s.className, s.medium].filter(Boolean).join(' ');
  ctx.fillStyle = INSPIRE_BLUE;
  fit(ctx, cls, 700, 58, 940);
  ctx.fillText(cls, c, 926);

  // Subject row: icon, subject (code), chapter
  const box = 168;
  const gap = 38;
  const codeText = s.code ? `(${s.code})` : '';
  const maxText = 960 - box - gap;
  let size = 100;
  let subjectW = 0;
  let codeW = 0;
  for (; size > 40; size -= 2) {
    ctx.font = `800 ${size}px ${FONT}`;
    subjectW = ctx.measureText(s.subject).width;
    ctx.font = `600 ${size * 0.5}px ${FONT}`;
    codeW = codeText ? ctx.measureText(codeText).width + 18 : 0;
    if (subjectW + codeW <= maxText) break;
  }
  const chapterText = s.chapter ? `Chapter ${s.chapter}` : '';
  ctx.font = `600 54px ${FONT}`;
  const textW = Math.max(subjectW + codeW, chapterText ? ctx.measureText(chapterText).width : 0);
  const left = c - (box + gap + textW) / 2;
  const top = 978;
  roundRectPath(ctx, left, top, box, box, 26);
  ctx.fillStyle = INSPIRE_BLUE;
  ctx.fill();
  drawIcon(ctx, iconFor(s.subject), left + box / 2, top + box / 2, 104, WHITE);

  const tx = left + box + gap;
  const subjectY = chapterText ? top + 82 : top + box / 2 + size * 0.36;
  ctx.textAlign = 'left';
  ctx.fillStyle = INSPIRE_BLUE;
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.fillText(s.subject, tx, subjectY);
  if (codeText) {
    ctx.font = `600 ${size * 0.5}px ${FONT}`;
    ctx.fillText(codeText, tx + subjectW + 18, subjectY);
  }
  if (chapterText) {
    ctx.font = `600 54px ${FONT}`;
    ctx.fillText(chapterText, tx + 3, top + 156);
  }

  // Time bar
  if (s.time) {
    ctx.fillStyle = INSPIRE_BLUE;
    ctx.fillRect(0, 1196, CARD_W, CARD_H - 1196);
    fit(ctx, s.time, 700, 74, 840);
    const w = ctx.measureText(s.time).width;
    const x = c - (w + 88) / 2;
    ctx.fillStyle = WHITE;
    ctx.fillText(s.time, x + 88, 1298);
    drawIcon(ctx, 'clock', x + 33, 1273, 70, WHITE);
  }
  ctx.restore();
}
