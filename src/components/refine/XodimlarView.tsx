"use client";

import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { XodimlarPage } from "./xodimlar/XodimlarPage";
import "./sotuvlar.css";
import "./yetkazib.css";
import "./xodimlar/xodimlar.css";

/** New design -> Xodimlar: staff, attendance and payroll on one page (Sotuvlar look). */
export function XodimlarView({ employees }: { employees: EmployeeRow[] }) {
  return (
    <div className="sv-page xd-page">
      <XodimlarPage employees={employees} />
    </div>
  );
}
