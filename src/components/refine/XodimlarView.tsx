"use client";

import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { XodimlarPage } from "./xodimlar/XodimlarPage";
import type { BranchOption } from "./filiallar/types";
import "./sotuvlar.css";
import "./yetkazib.css";
import "./xodimlar/xodimlar.css";

/** New design -> Xodimlar: staff, attendance and payroll on one page (Sotuvlar look). */
export function XodimlarView({ employees, branches }: { employees: EmployeeRow[]; branches: BranchOption[] }) {
  return (
    <div className="sv-page xd-page">
      <XodimlarPage employees={employees} branches={branches} />
    </div>
  );
}
