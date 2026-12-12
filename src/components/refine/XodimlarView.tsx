"use client";

import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { XodimlarPage } from "./xodimlar/XodimlarPage";
import type { BranchOption } from "./filiallar/types";
import "./sotuvlar.css";
import "./yetkazib.css";
import "./xodimlar/xodimlar.css";

/** New design -> Xodimlar: staff, attendance and payroll on one page (Sotuvlar look). */
export function XodimlarView({
  employees,
  branches,
  canSeePay,
}: {
  employees: EmployeeRow[];
  branches: BranchOption[];
  /** Whether pay is shown (see canSeePay in lib/payroll); without it, attendance only. */
  canSeePay: boolean;
}) {
  return (
    <div className="sv-page xd-page">
      <XodimlarPage employees={employees} branches={branches} canSeePay={canSeePay} />
    </div>
  );
}
