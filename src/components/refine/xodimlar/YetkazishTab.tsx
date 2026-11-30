"use client";

import { useState } from "react";
import { ChevronDown, Package } from "lucide-react";
import { formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { googleMapsUrl, yandexMapsUrl } from "@/lib/mapLinks";
import { FilterSelect, Hero, Loading, PeriodSwitch, TableFoot, exportCsv, useApi, usePaged, type Head } from "./shared";

type OrderStatus = "PENDING" | "CONFIRMED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELED" | "FAILED";
type Period = "today" | "week" | "month" | "all";

type Order = {
  id: string;
  customerName: string;
  customerPhone: string;
  extraPhone: string | null;
  customerAddress: string | null;
  customerLat: number | null;
  customerLng: number | null;
  total: number;
  status: OrderStatus;
  createdAt: string;
  courierId: string | null;
};

type Stats = { total: number; pending: number; delivered: number; failed: number; awaitingDelivery: number };

const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Yangi",
  CONFIRMED: "Tasdiqlangan",
  OUT_FOR_DELIVERY: "Yetkazilmoqda",
  DELIVERED: "Yetkazildi",
  CANCELED: "Bekor qilindi",
  FAILED: "Muvaffaqiyatsiz",
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  PENDING: "badge-info",
  CONFIRMED: "badge-warning",
  OUT_FOR_DELIVERY: "badge-warning",
  DELIVERED: "badge-success",
  CANCELED: "badge-danger",
  FAILED: "badge-danger",
};

const EMPTY_STATS: Stats = { total: 0, pending: 0, delivered: 0, failed: 0, awaitingDelivery: 0 };

export function YetkazishTab({ couriers, head }: { couriers: { id: string; name: string }[]; head: Head }) {
  const [period, setPeriod] = useState<Period>("today");
  const [courierId, setCourierId] = useState("all");
  const [actingId, setActingId] = useState<string | null>(null);

  const params = new URLSearchParams();
  if (period !== "all") params.set("period", period);
  if (courierId !== "all") params.set("courierId", courierId);
  const { data, loading, error, reload } = useApi<{ orders?: Order[]; stats?: Stats }>(
    `/api/orders?${params.toString()}`,
  );

  const orders = data?.orders ?? [];
  const stats = data?.stats ?? EMPTY_STATS;

  const paged = usePaged(orders);

  function exportRows() {
    exportCsv(
      "yetkazish.csv",
      ["Mijoz", "Telefon", "Manzil", "Sana", "Summa", "Holat", "Kuriyer"],
      orders.map((o) => [
        o.customerName,
        o.customerPhone,
        o.customerAddress ?? "",
        formatDateTime(o.createdAt),
        o.total,
        STATUS_LABEL[o.status],
        couriers.find((c) => c.id === o.courierId)?.name ?? "",
      ]),
    );
  }

  async function assignCourier(orderId: string, newCourierId: string) {
    setActingId(orderId);
    await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courierId: newCourierId || null }),
    });
    setActingId(null);
    reload();
  }

  return (
    <>
      {head()}

      <div className="sv-kpis">
        <Hero
          tone="primary"
          label="Jami"
          value={formatNumber(stats.total)}
          unit="ta"
          foot="Tanlangan davrdagi buyurtmalar"
        />
        <Hero
          tone="secondary"
          label="Kutilmoqda"
          value={formatNumber(stats.awaitingDelivery)}
          unit="ta"
          foot="Yetkazilishi kerak"
        />
        <Hero
          tone="success"
          label="Yetkazildi"
          value={formatNumber(stats.delivered)}
          unit="ta"
          foot="Muvaffaqiyatli yetkazilgan"
        />
        <Hero
          tone="brand"
          label="Muvaffaqiyatsiz"
          value={formatNumber(stats.failed)}
          unit="ta"
          foot="Yetkazib bo‘lmagan"
        />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <PeriodSwitch
            ariaLabel="Davr"
            value={period}
            onChange={(next) => {
              setPeriod(next);
              paged.setPage(1);
            }}
            options={[
              ["today", "Bugun"],
              ["week", "Hafta"],
              ["month", "Oy"],
              ["all", "Hammasi"],
            ]}
          />
          <span className="grow" />
          <FilterSelect
            value={courierId}
            onChange={(next) => {
              setCourierId(next);
              paged.setPage(1);
            }}
            ariaLabel="Kuriyer bo‘yicha"
          >
            <option value="all">Barcha kuriyerlar</option>
            {couriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </FilterSelect>
        </div>

        {loading ? (
          <Loading />
        ) : error ? (
          <div className="empty">
            <h4>{error}</h4>
          </div>
        ) : orders.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <Package className="ic" size={28} />
            </span>
            <h4>Yetkazib berishlar topilmadi</h4>
            <p>Tanlangan davr va kuriyer bo‘yicha buyurtma yo‘q.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mijoz</th>
                  <th>Manzil</th>
                  <th>Sana</th>
                  <th className="r">Summa</th>
                  <th>Holat</th>
                  <th>Kuriyer</th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((o) => (
                  <tr key={o.id} className="sv-row">
                    <td>
                      <div className="sv-cell">
                        <b className="rf-ellipsis">{o.customerName}</b>
                        <span className="mono">
                          {o.customerPhone}
                          {o.extraPhone && <> · {o.extraPhone}</>}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="sv-cell">
                        <div className="xd-addr" title={o.customerAddress ?? undefined}>
                          {o.customerAddress || <span className="xd-muted">—</span>}
                        </div>
                        {o.customerLat != null && o.customerLng != null && (
                          <span className="xd-links">
                            <a
                              href={yandexMapsUrl(o.customerLat, o.customerLng)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Yandex
                            </a>
                            <a
                              href={googleMapsUrl(o.customerLat, o.customerLng)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Google
                            </a>
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDateTime(o.createdAt)}</td>
                    <td className="r">
                      <div className="sv-cell sv-amount">
                        <b className="mono">{formatSom(o.total)}</b>
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                    </td>
                    <td>
                      <div className="control control-soft xd-courier-select rfm-select">
                        <select
                          aria-label={`${o.customerName}: kuriyer`}
                          value={o.courierId ?? ""}
                          disabled={actingId === o.id}
                          onChange={(event) => assignCourier(o.id, event.target.value)}
                        >
                          <option value="">Tayinlanmagan</option>
                          {couriers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="ic" size={14} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <TableFoot paged={paged} noun="buyurtma" onExport={exportRows} />
      </div>
    </>
  );
}
