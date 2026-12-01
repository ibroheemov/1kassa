"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, MoreHorizontal, Pencil, Plus, Search, Star, Store, Trash2 } from "lucide-react";
import { googleMapsUrl } from "@/lib/mapLinks";
import { RfModal } from "./RfModal";
import { BranchFormDrawer } from "./filiallar/BranchFormDrawer";
import type { BranchRow } from "./filiallar/types";
import { Hero, TableFoot, exportCsv, readError, usePaged } from "./xodimlar/shared";
import "./sotuvlar.css";
import "./yetkazib.css";
import "./xodimlar/xodimlar.css";
import "./filiallar/filiallar.css";

type MenuState = { id: string; right: number; top?: number; bottom?: number } | null;
const MENU_HEIGHT = 200;

/** New design -> Filiallar: the store's branches, where each one is, and who works there. */
export function FiliallarView({ branches }: { branches: BranchRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<BranchRow | "new" | null>(null);
  const [menu, setMenu] = useState<MenuState>(null);
  const [deleteTarget, setDeleteTarget] = useState<BranchRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [settingMainId, setSettingMainId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const total = branches.length;
  const main = branches.find((b) => b.isMain);
  const employees = branches.reduce((sum, b) => sum + b.employeeCount, 0);
  const withPlace = branches.filter((b) => b.lat != null && b.lng != null).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) => b.name.toLowerCase().includes(q) || b.address?.toLowerCase().includes(q));
  }, [branches, query]);
  const paged = usePaged(visible);

  // The row menu is fixed-positioned; close it on any outside click, scroll, resize or Escape.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  function exportRows() {
    exportCsv(
      "filiallar.csv",
      ["Filial", "Asosiy", "Manzil", "Kenglik", "Uzunlik", "Doira (m)", "Xodimlar"],
      visible.map((b) => [
        b.name,
        b.isMain ? "Ha" : "",
        b.address ?? "",
        b.lat ?? "",
        b.lng ?? "",
        b.lat != null ? b.radius : "",
        b.employeeCount,
      ]),
    );
  }

  async function makeMain(branch: BranchRow) {
    setActionError("");
    setSettingMainId(branch.id);
    const res = await fetch(`/api/branches/${branch.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isMain: true }),
    });
    setSettingMainId(null);
    if (!res.ok) {
      setActionError(await readError(res));
      return;
    }
    router.refresh();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");
    const res = await fetch(`/api/branches/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(await readError(res));
      return;
    }
    setDeleteTarget(null);
    router.refresh();
  }

  const menuBranch = menu ? branches.find((b) => b.id === menu.id) : null;

  return (
    <div className="sv-page xd-page fl-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Filiallar</h1>
          <p className="t-body-sm">Filiallar, joylashuvi va xodimlari</p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setDrawer("new")}>
            <Plus className="ic" size={18} />
            Yangi filial
          </button>
        </div>
      </div>

      <div className="sv-kpis">
        <Hero
          tone="primary"
          label="Filiallar"
          value={total}
          unit="ta"
          foot={main ? `Asosiy: ${main.name}` : undefined}
        />
        <Hero tone="info" label="Xodimlar" value={employees} unit="ta" foot="Barcha filiallar bo‘yicha" />
        <Hero tone="success" label="Joylashuvi bor" value={withPlace} unit={`/ ${total}`} foot="Kelishi tekshiriladi" />
        <Hero
          tone="brand"
          label="Joylashuvsiz"
          value={total - withPlace}
          unit="ta"
          foot={total - withPlace > 0 ? "Kelishi tekshirilmaydi" : "Hammasida joylashuv bor"}
        />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <div className="control control-soft control-lg sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="Filial nomi yoki manzili"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                paged.setPage(1);
              }}
              aria-label="Filial qidirish"
            />
          </div>
        </div>

        {actionError && <div className="alert alert-danger sv-error">{actionError}</div>}

        {visible.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <Store className="ic" size={28} />
            </span>
            <h4>Filial topilmadi</h4>
            <p>Qidiruvni o‘zgartirib ko‘ring.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Filial</th>
                  <th>Joylashuv</th>
                  <th className="r">Xodimlar</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((b) => (
                  <tr key={b.id} className="sv-row" tabIndex={0} onClick={() => setDrawer(b)}>
                    <td>
                      <div className="yb-name">
                        <span className="yb-avatar" aria-hidden="true">
                          {b.name.trim().charAt(0).toUpperCase() || "?"}
                        </span>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">
                            {b.name}
                            {b.isMain && <span className="badge badge-sm badge-primary xd-inline-badge">Asosiy</span>}
                          </b>
                          <span className="rf-ellipsis">{b.address || "Manzil kiritilmagan"}</span>
                        </div>
                      </div>
                    </td>
                    <td onClick={(event) => event.stopPropagation()}>
                      {b.lat != null && b.lng != null ? (
                        <div className="sv-cell">
                          <span className="badge badge-success">
                            <MapPin className="ic" size={12} />
                            Belgilangan · {b.radius} m
                          </span>
                          <a
                            className="fl-map"
                            style={{ marginLeft: 0 }}
                            href={googleMapsUrl(b.lat, b.lng)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Xaritada ochish
                          </a>
                        </div>
                      ) : (
                        <span className="badge badge-warning">Belgilanmagan</span>
                      )}
                    </td>
                    <td className="r mono strong fl-count">{b.employeeCount}</td>
                    <td className="yb-col-act r" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        className="row-act"
                        aria-label={`${b.name}: amallar`}
                        aria-haspopup="menu"
                        aria-expanded={menu?.id === b.id}
                        onClick={(event) => {
                          event.stopPropagation();
                          const rect = event.currentTarget.getBoundingClientRect();
                          const right = window.innerWidth - rect.right;
                          const below = window.innerHeight - rect.bottom;
                          setMenu(
                            menu?.id === b.id
                              ? null
                              : below >= MENU_HEIGHT || below >= rect.top
                                ? { id: b.id, top: rect.bottom + 4, right }
                                : { id: b.id, bottom: window.innerHeight - rect.top + 4, right },
                          );
                        }}
                      >
                        <MoreHorizontal className="ic" size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <TableFoot paged={paged} noun="filial" onExport={exportRows} />
      </div>

      {menu && menuBranch && (
        <div
          className="menu xd-menu"
          role="menu"
          style={{ top: menu.top, bottom: menu.bottom, right: menu.right }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setMenu(null);
              setDrawer(menuBranch);
            }}
          >
            <Pencil className="ic" size={16} />
            Tahrirlash
          </button>
          {!menuBranch.isMain && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              disabled={settingMainId === menuBranch.id}
              onClick={() => {
                setMenu(null);
                makeMain(menuBranch);
              }}
            >
              <Star className="ic" size={16} />
              Asosiy qilish
            </button>
          )}
          {!menuBranch.isMain && (
            <>
              <div className="menu-sep" />
              <button
                type="button"
                role="menuitem"
                className="menu-item is-danger"
                onClick={() => {
                  setMenu(null);
                  setDeleteError("");
                  setDeleteTarget(menuBranch);
                }}
              >
                <Trash2 className="ic" size={16} />
                O‘chirish
              </button>
            </>
          )}
        </div>
      )}

      {drawer && (
        <BranchFormDrawer
          key={drawer === "new" ? "new" : drawer.id}
          branch={drawer === "new" ? null : drawer}
          onClose={() => setDrawer(null)}
          onSaved={() => router.refresh()}
        />
      )}

      <RfModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        busy={deleting}
        width={440}
        title="Filialni o‘chirasizmi?"
        icon={<Trash2 className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Bekor qilish
            </button>
            <button
              type="button"
              className={`btn btn-danger${deleting ? " is-loading" : ""}`}
              onClick={confirmDelete}
              disabled={deleting}
            >
              O‘chirish
            </button>
          </>
        }
      >
        {deleteTarget && (
          <>
            <p className="t-body-sm">
              «{deleteTarget.name}» o‘chiriladi. Filialda xodim bo‘lsa, o‘chirib bo‘lmaydi. Bu amalni ortga qaytarib
              bo‘lmaydi.
            </p>
            {deleteError && (
              <div className="alert alert-danger rfm-alert" role="alert">
                <p>{deleteError}</p>
              </div>
            )}
          </>
        )}
      </RfModal>
    </div>
  );
}
