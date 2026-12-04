import { redirect } from "next/navigation";

// Sotuvchilar moved out of Moliya to the main menu; this keeps old links and bookmarks working.
export default function SotuvchilarRedirect() {
  redirect("/admin/sotuvchilar");
}
