import { notFound } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { findStoreBySlug } from "@/lib/storefront";

// Everyone who works in the store signs in here with their login (unique within the store).
export default async function StoreLoginPage(props: PageProps<"/[slug]/login">) {
  const { slug } = await props.params;
  const store = await findStoreBySlug(slug);
  if (!store) notFound();
  return <LoginForm mode="store" store={{ slug: store.slug, name: store.name }} />;
}
