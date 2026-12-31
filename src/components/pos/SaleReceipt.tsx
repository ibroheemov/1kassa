"use client";

import { useEffect, useRef } from "react";
import { formatNumber } from "@/lib/format";
import { resolveMethodLabel, type ReceiptSale, type ReceiptSettings } from "@/lib/receipt";
import { lineTotal } from "@/lib/qty";
import { totalOf, totalText } from "@/lib/units";

// One stylesheet for both the on-screen paper and the print window, so they always look the same.
export const SALE_RECEIPT_CSS = `
.rc-paper{position:relative;width:340px;max-width:100%;margin:0 auto;padding:28px 24px 26px;background:#fff;color:#111;font-family:'Roboto Variable',Roboto,Inter,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:14px;line-height:1.35;box-sizing:border-box}
.rc-paper *{box-sizing:border-box}
.rc-paper::before,.rc-paper::after{content:"";position:absolute;left:0;right:0;height:7px;pointer-events:none}
.rc-paper::before{top:-7px;background:conic-gradient(from -45deg at 50% 100%,#fff 0 90deg,transparent 0) 0 0/14px 7px repeat-x}
.rc-paper::after{bottom:-7px;background:conic-gradient(from 135deg at 50% 0,#fff 0 90deg,transparent 0) 0 0/14px 7px repeat-x}
.rc-logo{display:block;max-width:150px;max-height:56px;margin:0 auto 14px;object-fit:contain}
.rc-head{min-height:8px}
.rc-block{padding:12px 0;border-top:2px solid #eceef1}
.rc-meta{display:flex;flex-direction:column;gap:7px}
.rc-meta p{margin:0}
.rc-meta b{font-weight:700}
.rc-item{margin:0 0 4px;font-weight:700;text-transform:uppercase}
.rc-line{display:flex;align-items:baseline;gap:8px;margin:0}
.rc-line .rc-dots{flex:1;min-width:12px;border-bottom:1px dashed #c4c7cd;transform:translateY(-3px)}
.rc-line .rc-val{font-weight:700;white-space:nowrap}
.rc-line.rc-strong{font-weight:700}
.rc-line + .rc-line{margin-top:6px}
.rc-items .rc-item + .rc-line{margin-bottom:12px}
.rc-items > :last-child{margin-bottom:0}
.rc-barcode{display:block;width:100%;height:56px;margin-top:2px}
.rc-thanks{margin:10px 0 0;color:#777;font-size:14px;text-align:center}
.rc-code{margin:6px 0 0;color:#555;font-family:ui-monospace,'SF Mono',Menlo,monospace;font-size:12px;letter-spacing:.14em;text-align:center}
`;

const PRINT_CSS = `
@page{size:80mm auto;margin:0}
html,body{margin:0;background:#fff}
body{display:flex;justify-content:center}
.rc-paper{width:80mm;padding:8mm 5mm}
.rc-paper::before,.rc-paper::after{display:none}
`;

function formatReceiptDate(value: Date | string) {
  const d = typeof value === "string" ? new Date(value) : value;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function formatSpaced(amount: number) {
  return formatNumber(amount).replace(/,/g, " ");
}

/** Thermal-paper style receipt: header facts, items, totals and a barcode of the receipt number. */
export function SaleReceipt({
  sale,
  settings,
  paperRef,
}: {
  sale: ReceiptSale;
  settings: ReceiptSettings;
  paperRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const barcodeRef = useRef<SVGSVGElement>(null);
  const goods = totalText(totalOf(sale.items));
  const discount = sale.discountAmount ?? 0;
  const subtotal = sale.total + discount;
  const code = sale.number ?? "";
  const logo = settings.logoUrl;

  useEffect(() => {
    const svg = barcodeRef.current;
    if (!svg || !code) return;
    let cancelled = false;
    import("jsbarcode").then(({ default: JsBarcode }) => {
      if (cancelled) return;
      JsBarcode(svg, code, { format: "CODE128", width: 2, height: 56, displayValue: false, margin: 0 });
      // Stretch the bars to the paper width regardless of the code length.
      // JsBarcode writes sizes like "202px"; a viewBox needs plain numbers.
      const width = parseFloat(svg.getAttribute("width") ?? "") || 200;
      const height = parseFloat(svg.getAttribute("height") ?? "") || 56;
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      svg.setAttribute("preserveAspectRatio", "none");
      svg.removeAttribute("width");
      svg.removeAttribute("height");
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <>
      <style>{SALE_RECEIPT_CSS}</style>
      <div className="rc-paper" ref={paperRef}>
        <div className="rc-head">
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="rc-logo" src={logo} alt="" />
          )}
        </div>

        <div className="rc-block rc-meta">
          {code && (
            <p>
              <b>Sotuv:</b> #{code}
            </p>
          )}
          {settings.storeName && (
            <p>
              <b>Do‘kon: {settings.storeName}</b>
            </p>
          )}
          <p>
            <b>Sana:</b> {formatReceiptDate(sale.createdAt)}
          </p>
          {settings.phone && (
            <p>
              <b>Telefon:</b> {settings.phone}
            </p>
          )}
          {sale.soldByName && (
            <p>
              <b>Sotuvchi:</b> {sale.soldByName}
            </p>
          )}
          {sale.cashierName && (
            <p>
              <b>Kassir:</b> {sale.cashierName}
            </p>
          )}
          {sale.customerName && (
            <p>
              <b>Mijoz:</b> {sale.customerName}
            </p>
          )}
        </div>

        <div className="rc-block rc-items">
          {sale.items.map((item, index) => (
            <div key={`${item.name}-${index}`}>
              <p className="rc-item">
                {index + 1}. {item.name}
              </p>
              <p className="rc-line">
                <span>
                  {`${item.qty} ${item.unit || "dona"}`} x {item.price}
                </span>
                <span className="rc-dots" />
                <span className="rc-val">{formatSpaced(lineTotal(item.price, item.qty))} UZS</span>
              </p>
            </div>
          ))}
        </div>

        <div className="rc-block">
          <p className="rc-line rc-strong">
            <span>Mahsulotlarning umumiy soni</span>
            <span className="rc-dots" />
            <span className="rc-val">{goods}</span>
          </p>
        </div>

        <div className="rc-block">
          <p className="rc-line">
            <span>Oraliq jami</span>
            <span className="rc-dots" />
            <span className="rc-val">{formatSpaced(subtotal)} UZS</span>
          </p>
          {discount > 0 && (
            <p className="rc-line">
              <span>Chegirma</span>
              <span className="rc-dots" />
              <span className="rc-val">-{formatSpaced(discount)} UZS</span>
            </p>
          )}
          <p className="rc-line rc-strong">
            <span>JAMI</span>
            <span className="rc-dots" />
            <span className="rc-val">{formatSpaced(sale.total)} UZS</span>
          </p>
          <p className="rc-line">
            <span>To‘lov</span>
            <span className="rc-dots" />
            <span className="rc-val">{resolveMethodLabel(sale.method)}</span>
          </p>
        </div>

        <div className="rc-block">
          {code && <svg ref={barcodeRef} className="rc-barcode" aria-label={`Chek raqami ${code}`} />}
          <p className="rc-thanks">{settings.footer || "Xaridingiz uchun rahmat!"}</p>
        </div>
      </div>
    </>
  );
}

/** Prints the rendered receipt paper in its own window (80mm roll). */
export function printReceiptPaper(paper: HTMLElement | null) {
  if (!paper) return;
  const win = window.open("", "_blank", "width=420,height=700");
  if (!win) return;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Chek</title>
<style>${SALE_RECEIPT_CSS}${PRINT_CSS}</style></head><body>${paper.outerHTML.replaceAll('src="/', `src="${window.location.origin}/`)}
<script>window.onload = () => { window.print(); };</script></body></html>`);
  win.document.close();
}
