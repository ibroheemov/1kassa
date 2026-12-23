import { cookies } from "next/headers";
import { LoginForm } from "@/components/auth/LoginForm";
import { findStoreBySlug } from "@/lib/storefront";
import { LAST_STORE_COOKIE } from "@/lib/storeLogin";
import { LangProvider } from "@/lib/i18n/LangProvider";
import { requestLang } from "@/lib/i18n/server";

// The one sign-in page: owners by phone, staff by store code + login. ?store=<slug> (from old /<slug>/login links
// and staff logouts) or the store last signed in to on this device prefills the staff tab.
export default async function LoginPage(props: PageProps<"/login">) {
  const { store: storeParam } = await props.searchParams;
  const slug = (typeof storeParam === "string" ? storeParam : undefined) ?? (await cookies()).get(LAST_STORE_COOKIE)?.value;
  const store = slug ? await findStoreBySlug(slug) : null;
  return (
    <LangProvider lang={await requestLang()}>
      <LoginForm store={store ? { slug: store.slug, name: store.name } : null} />
    </LangProvider>
  );
}
