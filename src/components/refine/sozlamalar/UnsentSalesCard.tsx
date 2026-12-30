"use client";

import { useRef, useState } from "react";
import { CloudUpload, Loader2, Upload } from "lucide-react";
import { formatSom } from "@/lib/format";
import { postLateSale, type QueuedSale } from "@/lib/till";
import { readSalesFile } from "@/lib/tillFile";

type Result = { sent: number; left: { sale: QueuedSale; why: string }[] };

const PAUSED = { signin: "Qaytadan kiring", readOnly: "Obuna to‘lanmagan" };

/** Sends sales saved to a file on another device. Each is saved once, however often the file is sent. */
export function UnsentSalesCard() {
  const input = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function send(file: File) {
    setError("");
    setResult(null);
    const sales = readSalesFile(await file.text());
    if (!sales) return setError("Bu yuborilmagan savdolar fayli emas");
    setSending(true);
    const done: Result = { sent: 0, left: [] };
    for (const sale of sales) {
      const verdict = await postLateSale(sale.sale);
      if (verdict.kind === "sent") done.sent++;
      else {
        done.left.push({
          sale,
          why:
            verdict.kind === "refused"
              ? verdict.reason
              : verdict.kind === "paused"
                ? PAUSED[verdict.why]
                : "Server javob bermadi. Faylni yana yuklang: savdo ikki marta saqlanmaydi",
        });
      }
    }
    setSending(false);
    setResult(done);
  }

  return (
    <div className="card sz-card">
      <div className="sz-head">
        <span className="ic-tile">
          <CloudUpload className="ic" size={20} />
        </span>
        <div className="sz-head-text">
          <h3>Oflayn savdolar fayli</h3>
          <p>Boshqa qurilmada faylga saqlangan, hali yuborilmagan savdolarni yuklang.</p>
        </div>
      </div>
      <div>
        <button type="button" className="btn btn-outline" onClick={() => input.current?.click()} disabled={sending}>
          {sending ? <Loader2 className="ic sz-spin" size={16} /> : <Upload className="ic" size={16} />}
          Fayldan yuklash
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void send(file);
          }}
        />
      </div>
      {error && <div className="alert alert-danger sz-error">{error}</div>}
      {result && (
        <div className={`alert ${result.left.length ? "alert-warning" : "alert-success"}`} role="status">
          <div>
            <b>Yuborildi: {result.sent}</b>
            {result.left.map(({ sale, why }) => (
              <p key={sale.sale.id}>
                {formatSom(sale.total)} · {why}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
