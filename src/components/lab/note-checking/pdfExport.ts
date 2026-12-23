import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';

// Not canvas.width / width: the canvas width is rounded, and that error grows down a long document.
const SCALE = 2;

// Renders an on-screen A4 sheet to a multi-page PDF. Pages are cut at row boundaries (elements marked
// `.np-avoid`, `tr`, or `.np-force-break` for a forced new page) so no row is split in half.
export async function exportSheetToPdf(el: HTMLElement, filename: string, marginMm: number) {
  // Measured in the copy that is drawn: its rows can be a little higher or lower than those on the page.
  let breaks: number[] = [];
  let forced: number[] = [];
  let width = el.offsetWidth;
  let total = el.offsetHeight;
  const canvas = await html2canvas(el, {
    scale: SCALE,
    backgroundColor: '#ffffff',
    useCORS: true,
    onclone: (_doc, copy) => {
      const root = copy.getBoundingClientRect();
      const tops = (sel: string) =>
        [...new Set(Array.from(copy.querySelectorAll<HTMLElement>(sel)).map(n => n.getBoundingClientRect().top - root.top))].sort((a, b) => a - b);
      breaks = tops('.np-avoid, tr');
      forced = tops('.np-force-break');
      width = root.width;
      total = root.height;
    }
  });
  const pageH = (width * (297 - 2 * marginMm)) / (210 - 2 * marginMm);

  const cuts: number[] = [0];
  let start = 0;
  while (total - start > pageH + 0.5) {
    const limit = start + pageH;
    const forcedCut = forced.find(f => f > start + 1 && f <= limit);
    const cut = forcedCut ?? breaks.filter(b => b > start + 1 && b <= limit + 0.5).pop() ?? limit;
    cuts.push(cut);
    start = cut;
  }
  cuts.push(total);

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const widthMm = 210 - 2 * marginMm;
  for (let i = 0; i < cuts.length - 1; i++) {
    const h = cuts[i + 1] - cuts[i];
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = Math.max(1, Math.round(h * SCALE));
    const ctx = slice.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, Math.round(cuts[i] * SCALE), canvas.width, slice.height, 0, 0, slice.width, slice.height);
    if (i > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL('image/jpeg', 0.95), 'JPEG', marginMm, marginMm, widthMm, (h / width) * widthMm);
  }
  pdf.save(filename);
}
