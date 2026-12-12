import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { isLoginTaken } from "@/lib/loginUnique";
import { ensureMainBranch } from "@/lib/branches";
import { normalizeWorkDays } from "@/lib/workDays";
import { canSeePay } from "@/lib/payroll";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const employees = await prisma.employee.findMany({
    // The branch's own employees (all of them in the admin's "all branches" view).
    where: { storeId: session.storeId, active: true, ...branchWhere(scope) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ employees });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const body = await req.json();
  if (!body.name) return NextResponse.json({ error: "Ismni kiriting" }, { status: 400 });
  if (!body.login) return NextResponse.json({ error: "Login kiriting" }, { status: 400 });
  if (!body.password) return NextResponse.json({ error: "Parol kiriting" }, { status: 400 });

  const login = String(body.login).trim();
  if (await isLoginTaken(session.storeId, login)) return NextResponse.json({ error: "Bu login band" }, { status: 400 });
  const passwordHash = await bcrypt.hash(String(body.password), 10);
  // No branch given (for example from the Old design form): the employee joins the branch being worked in,
  // or the main branch in the "all branches" view.
  const branchId = body.branchId ? String(body.branchId) : (scope.branchId ?? (await ensureMainBranch(session.storeId)).id);
  if (body.branchId && !(await prisma.branch.findFirst({ where: { id: branchId, storeId: session.storeId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Filial topilmadi" }, { status: 400 });
  }

  const employee = await prisma.employee.create({
    data: {
      storeId: session.storeId,
      name: body.name,
      position: body.position || null,
      branchId,
      phone: body.phone || null,
      login,
      passwordHash,
      isCourier: Boolean(body.isCourier),
      // Pay is set only by those who may see it (see canSeePay).
      ...(canSeePay(scope)
        ? {
            salary: Number(body.salary ?? 0),
            salaryType: body.salaryType === "DAILY" ? "DAILY" : body.salaryType === "HOURLY" ? "HOURLY" : "MONTHLY",
          }
        : {}),
      // Left out (for example by the Old design form): the database default, every day.
      ...(normalizeWorkDays(body.workDays) ? { workDays: normalizeWorkDays(body.workDays)! } : {}),
      deductLateEarly: Boolean(body.deductLateEarly),
      workStartTime: body.workStartTime || null,
      workEndTime: body.workEndTime || null,
      photoUrl: body.photoUrl || null,
      faceDescriptor: body.faceDescriptor || null,
      allowedLocationName: body.allowedLocationName || null,
      allowedLat: body.allowedLat != null ? Number(body.allowedLat) : null,
      allowedLng: body.allowedLng != null ? Number(body.allowedLng) : null,
      allowedRadius: body.allowedRadius != null ? Number(body.allowedRadius) : 100,
    },
  });

  return NextResponse.json({ employee: { id: employee.id, name: employee.name } }, { status: 201 });
}
