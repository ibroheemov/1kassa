"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CloudOff, CloudUpload, Download, Info, Loader2, RefreshCw } from "lucide-react";
import { openSubscription, useBillingLock } from "@/components/refine/billingLock";
import { formatSom } from "@/lib/format";
import { maySend, retryRefused, tryNow, useTill, waitingSales, type QueuedSale } from "@/lib/till";
import { saveSalesFile } from "@/lib/tillFile";
import { RfModal } from "../refine/RfModal";
import "./till-status.css";

const moment = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Above the sale screen while there is something to know: no server, sales not sent yet, or sales it won't take. */
export function TillStatus() {
  const till = useTill();
  const billing = useBillingLock();
  const [open, setOpen] = useState(false);
  const { offline, paused, sales, sending } = till;
  const refused = sales.filter((entry) => entry.refused).length;
  const waiting = waitingSales(till).length;
  const count = sales.length;

  if (!offline && !count) return null;

  const [title, hint] = offline
    ? [
        "Oflayn",
        till.canSell && till.copyAt
          ? `Naqd va karta bilan soting. Narxlar ${moment(till.copyAt)} holatiga`
          : "Server bilan aloqa yo‘q. Bu qurilmada oflayn sotib bo‘lmaydi",
      ]
    : paused === "signin"
      ? ["Savdolar yuborilmadi", "Yuborish uchun qaytadan kiring"]
      : paused === "readOnly"
        ? ["Savdolar yuborilmadi", "Obuna to‘lanmagan. To‘lov qilinsa, o‘zi yuboriladi"]
        : refused
          ? ["E’tibor kerak", `Server qabul qilmagan savdolar: ${refused}`]
          : waitingSales(till).some((entry) => entry.tries > 0)
            ? ["Savdolar hali yuborilmadi", "Serverda xatolik. O‘zi yana urinib ko‘radi"]
            : waiting
              ? ["Aloqa tiklandi", "Oflayn savdolar yuborilmoqda"]
              : ["Yuborilmagan savdolar bor", "Ularni sotgan xodim yoki administrator yuborishi kerak"];
  const Icon = offline ? CloudOff : refused || paused ? AlertTriangle : CloudUpload;

  return (
    <>
      <div className={`ts-strip${refused && !offline ? " is-danger" : offline || paused ? "" : " is-info"}`} role="status">
        <span className="ts-ic" aria-hidden="true">
          <Icon size={22} />
        </span>
        <span className="ts-text">
          <b>{title}</b>
          <span>{hint}</span>
        </span>
        {count > 0 && (
          <button type="button" className="ts-btn is-solid" onClick={() => setOpen(true)}>
            Yuborilmagan: {count}
          </button>
        )}
        {!offline && paused === "signin" ? (
          <Link className="ts-btn" href="/login">
            Kirish
          </Link>
        ) : !offline && paused === "readOnly" && billing.isOwner ? (
          <button type="button" className="ts-btn" onClick={openSubscription}>
            To‘lash
          </button>
        ) : offline || waiting > 0 ? (
          <button type="button" className="ts-btn" onClick={() => void tryNow()} disabled={sending}>
            {sending ? <Loader2 className="ts-spin" size={18} aria-hidden="true" /> : <RefreshCw size={18} aria-hidden="true" />}
            {waiting ? "Hozir yuborish" : "Qayta ulanish"}
          </button>
        ) : null}
      </div>
      {open && count > 0 && <UnsentSales onClose={() => setOpen(false)} />}
    </>
  );
}

function UnsentSales({ onClose }: { onClose: () => void }) {
  const till = useTill();
  const { sales, sending, owner } = till;
  const total = sales.reduce((sum, entry) => sum + entry.total, 0);

  async function sendNow() {
    await retryRefused();
    await tryNow();
  }

  const why = (entry: QueuedSale) =>
    entry.refused ?? (maySend(entry, owner) ? null : "Uni sotgan xodim yoki administrator yuborishi kerak");

  return (
    <RfModal
      open
      onClose={onClose}
      title="Yuborilmagan savdolar"
      description="Ular shu qurilmada saqlanmoqda va aloqa tiklangach o‘zi yuboriladi."
      icon={<CloudUpload className="ic" size={20} />}
      width={620}
      className="rfm-xl"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => saveSalesFile(sales)}>
            <Download className="ic" size={18} />
            Faylga saqlash
          </button>
          <button type="button" className={`btn btn-primary${sending ? " is-loading" : ""}`} onClick={() => void sendNow()} disabled={sending}>
            Hozir yuborish
          </button>
        </>
      }
    >
      <div className="ts-total">
        <span>{sales.length} ta savdo</span>
        <strong className="mono">{formatSom(total)}</strong>
      </div>
      <ul className="ts-list">
        {sales.map((entry) => (
          <li key={entry.sale.id}>
            <span className="ts-row">
              <b>{entry.names.join(", ")}</b>
              <strong className="mono">{formatSom(entry.total)}</strong>
            </span>
            <span className="ts-meta">
              {moment(entry.sale.soldAt)} · {entry.madeBy}
            </span>
            {why(entry) && (
              <span className="ts-why">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{why(entry)}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      {!till.safe && (
        <p className="ts-note">
          <Info size={18} aria-hidden="true" />
          <span>Brauzer ma’lumotlarini tozalamang: yuborilmagan savdolar o‘chib ketadi. Ehtiyot uchun ularni faylga saqlab qo‘ying.</span>
        </p>
      )}
    </RfModal>
  );
}
