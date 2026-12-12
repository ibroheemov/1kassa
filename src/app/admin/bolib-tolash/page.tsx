import { redirect } from "next/navigation";

// The installments page was renamed "Bo‘lib to‘lash" -> "Nasiya"; old links and bookmarks land on the new address.
export default function OldInstallmentsPage() {
  redirect("/admin/nasiya");
}
