import { NewStoreForm } from "@/components/platform/NewStoreForm";
import { PageHead } from "@/components/platform/ui";
import { getBillingSettings } from "@/lib/billing";

export const dynamic = "force-dynamic";

export default async function NewStorePage() {
  const settings = await getBillingSettings();
  return (
    <>
      <PageHead title="Yangi do‘kon" subtitle="Do‘kon, uning asosiy filiali va egasining hisobi birga yaratiladi." />
      <NewStoreForm defaultTrialDays={settings.trialDays} />
    </>
  );
}
