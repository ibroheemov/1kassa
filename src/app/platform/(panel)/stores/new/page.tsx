import { NewStoreForm } from "@/components/platform/NewStoreForm";
import { getBillingSettings } from "@/lib/billing";

export const dynamic = "force-dynamic";

export default async function NewStorePage() {
  const settings = await getBillingSettings();
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">Yangi do&apos;kon</h1>
        <p className="text-sm text-muted">Do&apos;kon, uning asosiy filiali va egasining hisobi birga yaratiladi.</p>
      </div>
      <NewStoreForm defaultTrialDays={settings.trialDays} />
    </div>
  );
}
