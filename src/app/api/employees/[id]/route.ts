import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { isLoginTaken } from "@/lib/loginUnique";
import { ALL_WEEKDAYS, normalizeWorkDays } from "@/lib/workDays";
import { canSeePay } from "@/lib/payroll";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/employees/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;
  const employee = await prisma.employee.findFirst({ where: { id, storeId: session.storeId, ...branchWhere(scope) } });
  if (!employee) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const body = await req.json();
  const newLogin = body.login ? String(body.login).trim() : null;
  if (newLogin && newLogin !== employee.login && (await isLoginTaken(session.storeId, newLogin, id))) {
    return NextResponse.json({ error: "Bu login band" }, { status: 400 });
  }
  if (
    body.branchId &&
    !(await prisma.branch.findFirst({
      where: { id: String(body.branchId), storeId: session.storeId },
      select: { id: true },
    }))
  ) {
    return NextResponse.json({ error: "Filial topilmadi" }, { status: 400 });
  }
  const updated = await prisma.employee.update({
    where: { id },
    data: {
      name: body.name,
      position: body.position !== undefined ? body.position || null : employee.position,
      branchId: body.branchId !== undefined ? body.branchId || null : employee.branchId,
      phone: body.phone || null,
      // Pay is changed only by those who may see it (see canSeePay); anyone else's edit leaves it as it was.
      salary: canSeePay(scope) ? Number(body.salary ?? employee.salary) : employee.salary,
      salaryType: !canSeePay(scope)
        ? employee.salaryType
        : body.salaryType === "DAILY"
          ? "DAILY"
          : body.salaryType === "HOURLY"
            ? "HOURLY"
            : body.salaryType === "MONTHLY"
              ? "MONTHLY"
              : employee.salaryType,
      // An empty list means "no days chosen": every day counts as a working day.
      workDays:
        Array.isArray(body.workDays) && body.workDays.length === 0
          ? ALL_WEEKDAYS
          : (normalizeWorkDays(body.workDays) ?? employee.workDays),
      deductLateEarly: body.deductLateEarly !== undefined ? Boolean(body.deductLateEarly) : employee.deductLateEarly,
      workStartTime: body.workStartTime !== undefined ? body.workStartTime || null : employee.workStartTime,
      workEndTime: body.workEndTime !== undefined ? body.workEndTime || null : employee.workEndTime,
      login: newLogin || employee.login,
      passwordHash: body.password ? await bcrypt.hash(String(body.password), 10) : employee.passwordHash,
      isCourier: body.isCourier ?? employee.isCourier,
      photoUrl: body.photoUrl !== undefined ? body.photoUrl || null : employee.photoUrl,
      faceDescriptor: body.faceDescriptor !== undefined ? body.faceDescriptor || null : employee.faceDescriptor,
      allowedLocationName:
        body.allowedLocationName !== undefined ? body.allowedLocationName || null : employee.allowedLocationName,
      allowedLat:
        body.allowedLat !== undefined
          ? body.allowedLat != null
            ? Number(body.allowedLat)
            : null
          : employee.allowedLat,
      allowedLng:
        body.allowedLng !== undefined
          ? body.allowedLng != null
            ? Number(body.allowedLng)
            : null
          : employee.allowedLng,
      allowedRadius:
        body.allowedRadius !== undefined
          ? body.allowedRadius != null
            ? Number(body.allowedRadius)
            : null
          : employee.allowedRadius,
      active: body.active ?? employee.active,
    },
  });
  return NextResponse.json({ employee: { id: updated.id, name: updated.name } });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/employees/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;
  const employee = await prisma.employee.findFirst({ where: { id, storeId: session.storeId, ...branchWhere(scope) } });
  if (!employee) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  await prisma.employee.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
