import { Buffer } from 'node:buffer';
import { includedVat, readVatSnapshot, vatRateLabel } from '@jelly/storefront-schema';
const escapeHtml = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function invoiceHtml(snapshot: any) { const o = snapshot.order ?? snapshot; const items = snapshot.items ?? []; const money = (n: number) => `${o.currency} ${(n / 100).toFixed(2)}`; return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(o.number)}</title><style>body{font:16px Arial;max-width:850px;margin:40px auto;color:#17243a}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:12px;border-bottom:1px solid #ddd}p{line-height:1.6}@media print{button{display:none}}</style></head><body><button onclick="window.print()">Print invoice</button><h1>Invoice ${escapeHtml(o.number)}</h1><p>Date: ${escapeHtml(o.createdAt)}<br>Customer: ${escapeHtml(o.customerSnapshot?.name ?? o.customerSnapshot?.email)}<br>Currency: ${escapeHtml(o.currency)}</p><table><thead><tr><th>Product</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>${items.map((i: any) => `<tr><td>${escapeHtml(i.titleSnapshot)}</td><td>${i.quantity}</td><td>${money(i.unitPriceMinor)}</td><td>${money(i.unitPriceMinor * i.quantity)}</td></tr>`).join('')}</tbody></table><p>Subtotal: ${money(o.subtotalMinor)}<br>Shipping: ${money(o.shippingMinor)}<br>Discount: ${o.discountMinor == null ? 'Not recorded' : money(o.discountMinor)}<br>${taxLine(o, money).map(escapeHtml).join('<br>')}<br><strong>Total: ${money(o.totalMinor)}</strong>${paymentLines(snapshot, money).map(l => '<br>' + escapeHtml(l)).join('')}</p></body></html>`; }
/** VAT-registered shops sell VAT-inclusive: show the VAT inside the total and the VAT number; otherwise the old tax line. */
function taxLine(o: any, money: (n: number) => string): string[] {
    const vat = readVatSnapshot(o.vatSnapshot);
    if (vat) return [`VAT included (${vatRateLabel(vat.rate)}): ${money(includedVat(Number(o.totalMinor), vat.rate))}`, ...(vat.number ? [`VAT number: ${vat.number}`] : [])];
    return [`Tax: ${o.taxMinor == null ? 'Not recorded' : money(o.taxMinor)}`];
}
const METHOD_NAMES: Record<string, string> = { bank_transfer: 'Bank transfer', cash_on_delivery: 'Cash on delivery', pay_in_store: 'Pay in store' };
/** For orders paid outside the card form: how they are paid, and the amount due until the shop has marked them paid. */
function paymentLines(snapshot: any, money: (n: number) => string): string[] {
    const o = snapshot.order ?? snapshot;
    const name = METHOD_NAMES[String(o.paymentMethod ?? '')];
    if (!name) return [];
    const status = snapshot.payment?.status;
    const settled = status === 'PAID' || status === 'REFUNDED';
    return [`Payment method: ${name}`, settled ? 'Paid' : `Payment due: ${money(Number(o.totalMinor))}`];
}
/** Minimal paginated PDF writer. Text is encoded as WinAnsi-compatible ASCII. */
export function invoicePdf(snapshot: any): Buffer { const o = snapshot.order ?? snapshot; const lines = [`Invoice ${o.number}`, `Date: ${o.createdAt}`, `Customer: ${o.customerSnapshot?.name ?? o.customerSnapshot?.email ?? ''}`, '', ...(snapshot.items ?? []).map((i: any) => `${i.titleSnapshot}  x ${i.quantity}    ${o.currency} ${(i.unitPriceMinor * i.quantity / 100).toFixed(2)}`), '', `Subtotal: ${o.currency} ${(o.subtotalMinor / 100).toFixed(2)}`, `Shipping: ${o.currency} ${(o.shippingMinor / 100).toFixed(2)}`, ...taxLine(o, (n: number) => `${o.currency} ${(n / 100).toFixed(2)}`), `Discount: ${o.discountMinor == null ? 'Not recorded' : (o.discountMinor / 100).toFixed(2)}`, `TOTAL: ${o.currency} ${(o.totalMinor / 100).toFixed(2)}`, ...paymentLines(snapshot, (n: number) => `${o.currency} ${(n / 100).toFixed(2)}`)]; const pages: string[][] = []; for (let i = 0; i < lines.length; i += 44)
    pages.push(lines.slice(i, i + 44)); const objects: string[] = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']; const kids: number[] = []; for (const page of pages) {
    const number = objects.length + 1;
    kids.push(number);
    const text = page.map((line, i) => `${i ? '0 -16 Td ' : ''}(${String(line).replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '\\$&')}) Tj`).join('\n');
    const stream = `BT /F1 11 Tf 45 790 Td ${text} ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${number + 1} 0 R >>`, `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
} objects[0] = '<< /Type /Catalog /Pages 2 0 R >>'; objects[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`; let output = '%PDF-1.4\n'; const offsets = [0]; for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(output));
    output += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
} const start = Buffer.byteLength(output); output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('') + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`; return Buffer.from(output); }
