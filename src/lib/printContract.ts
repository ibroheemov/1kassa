import { formatSom } from "./format";
import { timesText } from "./units";
import type { Contract } from "./installmentPlans";

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const shortDate = (date: string) => date.split("-").reverse().join(".");

/** Prints a contract's goods and monthly schedule on a page, with room for both signatures. */
export function printContract(c: Contract, store: { name: string; phone: string | null }) {
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) return;
  const row = (cells: string[]) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Nasiya #${c.number}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:32px}h1{font-size:20px;margin:0 0 4px}p{margin:2px 0}
table{width:100%;border-collapse:collapse;margin:16px 0}td,th{border:1px solid #bbb;padding:6px 8px;text-align:left}
.sign{display:flex;justify-content:space-between;margin-top:48px}</style></head><body>
<h1>Nasiya jadvali #${c.number}</h1>
<p>${esc(store.name)}${store.phone ? ` · ${esc(store.phone)}` : ""}</p>
<p>Mijoz: <b>${esc(c.customerName)}</b>${c.customerPhone ? ` · ${esc(c.customerPhone)}` : ""}</p>
<p>Sana: ${shortDate(c.date)} · Muddat: ${c.months} oy</p>
<table><tr><th>Mahsulot</th><th>Soni</th><th>Narxi</th></tr>${c.items.map((i) => row([esc(i.name), esc(timesText(i.qty, i.unit)), formatSom(i.price)])).join("")}</table>
<p>Shartnoma summasi: <b>${formatSom(c.total)}</b></p>
<p>Boshlang‘ich to‘lov: ${formatSom(c.downPayment)} · Nasiyaga: ${formatSom(c.financed)} · Qoldiq: ${formatSom(c.remaining)}</p>
<table><tr><th>№</th><th>Sana</th><th>Summa</th><th>To‘langan</th></tr>${c.schedule
    .map((d) => row([String(d.seq), shortDate(d.date), formatSom(d.amount), d.paid ? formatSom(d.paid) : ""]))
    .join("")}</table>
<div class="sign"><span>Sotuvchi: ______________</span><span>Mijoz: ______________</span></div>
<script>window.onload = () => { window.print(); };</script></body></html>`);
  win.document.close();
}
