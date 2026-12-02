import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useI18n } from "@/hooks/use-i18n";
import { readText, type Manifest } from "./coverage";

export function Sample({
  sample,
  owner,
}: {
  sample: Manifest["samples"][number];
  owner: string;
}) {
  const { t } = useI18n();
  const query = useQuery({
    queryKey: ["response-check-sample", owner, sample.id],
    queryFn: async ({ signal }) =>
      (await readText(sample.id, signal))[0]?.slice(0, 160) ?? "",
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return (
    <li className="border-border grid gap-1 border-b py-3 last:border-0">
      <Link
        className="text-sm font-medium underline underline-offset-4 break-all"
        to={`/sessions/${sample.session}?inspect=${sample.id}`}
      >
        {sample.label}
      </Link>
      <p className="text-muted-foreground break-words text-sm">
        {query.isError
          ? query.error.message
          : query.isPending
            ? "…"
            : query.data || t("check.unavailable")}
      </p>
    </li>
  );
}
