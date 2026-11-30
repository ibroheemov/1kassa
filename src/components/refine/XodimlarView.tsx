"use client";

import { useState, type ReactNode } from "react";
import { ListChecks, Package, Users, Wallet, type LucideIcon } from "lucide-react";
import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { EmployeesTab } from "./xodimlar/EmployeesTab";
import { YetkazishTab } from "./xodimlar/YetkazishTab";
import { DavomatTab } from "./xodimlar/DavomatTab";
import { OylikTab } from "./xodimlar/OylikTab";
import type { XodimlarTab } from "./xodimlar/shared";
import "./sotuvlar.css";
import "./yetkazib.css";
import "./xodimlar/xodimlar.css";

const TABS: { key: XodimlarTab; label: string; icon: LucideIcon }[] = [
  { key: "xodimlar", label: "Xodimlar", icon: Users },
  { key: "yetkazish", label: "Yetkazish", icon: Package },
  { key: "davomat", label: "Davomat", icon: ListChecks },
  { key: "oylik", label: "Oylik", icon: Wallet },
];

/** New design -> Xodimlar: staff, deliveries, attendance and payroll behind one segmented switch (Sotuvlar look). */
export function XodimlarView({ employees }: { employees: EmployeeRow[] }) {
  const [tab, setTab] = useState<XodimlarTab>("xodimlar");

  const employeeOptions = employees.map((e) => ({ id: e.id, name: e.name }));
  const courierOptions = employees.filter((e) => e.isCourier).map((e) => ({ id: e.id, name: e.name }));

  // Every tab renders this first, with its own primary action.
  const head = (acts?: ReactNode) => (
    <>
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Xodimlar</h1>
          <p className="t-body-sm">Xodimlar, yetkazish, davomat va maosh</p>
        </div>
        {acts && <div className="acts">{acts}</div>}
      </div>
      <div className="seg xd-switch" role="tablist" aria-label="Bo‘limlar">
        {TABS.map((t) => (
          <button
            type="button"
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? "is-active" : ""}
            onClick={() => setTab(t.key)}
          >
            <t.icon className="ic" size={16} />
            {t.label}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <div className="sv-page xd-page">
      {tab === "xodimlar" && <EmployeesTab employees={employees} head={head} />}
      {tab === "yetkazish" && <YetkazishTab couriers={courierOptions} head={head} />}
      {tab === "davomat" && <DavomatTab employees={employeeOptions} head={head} />}
      {tab === "oylik" && <OylikTab employees={employeeOptions} head={head} />}
    </div>
  );
}
