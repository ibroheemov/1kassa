import { notFound, redirect } from "next/navigation";
import { getScope } from "@/lib/scope";
import { getUsdRate } from "@/lib/usdRate";
import { getRevaluationDetail } from "@/lib/revaluation";
import { RevaluationDetailView } from "@/components/refine/ombor/RevaluationDetailView";

export default async function RevaluationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const scope = await getScope();
  if (!scope) redirect("/login");

  const { id } = await params;
  const [revaluation, usdRateInfo] = await Promise.all([
    getRevaluationDetail(scope.storeId, id),
    getUsdRate(scope.storeId),
  ]);
  if (!revaluation) notFound();

  return <RevaluationDetailView initialRevaluation={revaluation} storeUsdRate={usdRateInfo?.rate ?? null} />;
}
