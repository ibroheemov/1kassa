import { redirect } from "next/navigation";

// The report and the list are one page now; this keeps old links and bookmarks working.
export default function BranchReportRedirect() {
  redirect("/admin/filiallar");
}
