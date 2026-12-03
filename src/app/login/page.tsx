import { cookies } from "next/headers";
import { LoginForm } from "@/components/auth/LoginForm";
import { findStoreBySlug } from "@/lib/storefront";
import { LAST_STORE_COOKIE } from "@/lib/storeLogin";

// Store administrators sign in here by phone. Staff sign in at /<slug>/login; the store they last used is offered.
export default async function LoginPage() {
  const lastSlug = (await cookies()).get(LAST_STORE_COOKIE)?.value;
  const lastStore = lastSlug ? await findStoreBySlug(lastSlug) : null;
  return <LoginForm mode="phone" lastStore={lastStore ? { slug: lastStore.slug, name: lastStore.name } : null} />;
}
