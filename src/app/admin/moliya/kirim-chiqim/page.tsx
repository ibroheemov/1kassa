import { redirect } from "next/navigation";

// "Kirim va chiqim" was merged into Moliya -> Kassa; this keeps old links and bookmarks working.
export default function KirimChiqimRedirect() {
  redirect("/admin/moliya");
}
