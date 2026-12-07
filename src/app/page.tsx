import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Landing } from "@/components/marketing/Landing";

export default async function Home() {
  const session = await getSession();
  if (session) redirect("/admin");
  return <Landing />;
}
