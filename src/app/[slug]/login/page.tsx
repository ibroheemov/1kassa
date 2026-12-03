import { redirect } from "next/navigation";

// Staff used to sign in here; everyone now signs in at /login. Kept so saved links still work.
export default async function StoreLoginPage(props: PageProps<"/[slug]/login">) {
  const { slug } = await props.params;
  redirect(`/login?store=${encodeURIComponent(slug)}`);
}
