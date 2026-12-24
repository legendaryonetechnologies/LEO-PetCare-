import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { csvEscape } from './utils';

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) => r.map(csvEscape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  const data = [headers, ...rows];
  const worksheet = XLSX.utils.aoa_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPdfTable(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(16);
  doc.setTextColor(76, 29, 149); // lavender-900
  doc.text('LEO PetCare', 14, 16);
  doc.setFontSize(10);
  doc.setTextColor(91, 85, 117);
  doc.text(title, 14, 23);
  doc.setFontSize(8.5);
  doc.text(subtitle, 14, 29);

  autoTable(doc, {
    startY: 34,
    head: [headers],
    body: rows.map((r) => r.map(String)),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [124, 58, 237], textColor: 255 },
    alternateRowStyles: { fillColor: [246, 244, 255] },
  });

  doc.setFontSize(7.5);
  doc.setTextColor(125, 119, 150);
  doc.text('Powered by Legendary One — Frontend-only Demo Data', 14, doc.internal.pageSize.height - 8);
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
