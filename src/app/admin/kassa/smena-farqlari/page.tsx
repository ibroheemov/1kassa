import { redirect } from "next/navigation";

// The Kassa pages were merged into one; this keeps old links and bookmarks working.
export default function Redirect() {
  redirect("/admin/kassa?tab=smena-farqlari");
}
