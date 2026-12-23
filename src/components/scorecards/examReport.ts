import './ExamReportCore.js';

// ExamReportCore.js is shared with the desktop server, which loads these libraries from static/vendor.
export const examReport = (window as any).AimsExamReport;
examReport.libs = async () => {
  const [html2canvas, jspdf, jszip] = await Promise.all([import('html2canvas-pro'), import('jspdf'), import('jszip')]);
  return { html2canvas: html2canvas.default, jsPDF: jspdf.default, JSZip: jszip.default };
};
