import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Input, Card, CardContent } from "@lexmount.com/abyss-ui";
import { BaseLayout } from "@/components/layouts/base-layout";
import { useI18n } from "@/hooks/use-i18n";
import { listExamples } from "@/api/eval-examples";

export default function EvalExamplesPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();

  const query = useQuery({
    queryKey: ["eval-examples", params.toString()],
    queryFn: ({ signal }) => listExamples(params, signal),
    gcTime: 0,
  });
  const rows = query.data;
  const dataset = params.get("dataset") ?? "";
  return (
    <BaseLayout title={t("examples.library")}>
      <main className="mx-auto w-full max-w-4xl space-y-4 px-4">
        <form
          key={dataset}
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(
              new FormData(e.currentTarget).get("dataset") ?? "",
            ).trim();
            setParams(name ? { dataset: name } : {});
          }}
        >
          <label className="grow">
            {t("examples.filter")}
            <Input name="dataset" defaultValue={dataset} />
          </label>
          <Button variant="outline">{t("examples.apply")}</Button>
        </form>
        {query.isError && <p role="alert">{query.error.message}</p>}
        {query.isLoading && <p role="status">{t("examples.loading")}</p>}
        {rows?.length === 0 && <p>{t("examples.empty")}</p>}
        {rows?.map((row) => (
          <Card key={row.position}>
            <CardContent className="space-y-3 py-4">
              <h2 className="font-semibold">{row.dataset}</h2>
              <dl className="grid gap-2">
                <dt className="text-muted-foreground text-xs">{t("examples.input")}</dt>
                <dd className="whitespace-pre-wrap break-words">{row.input}</dd>
                <dt className="text-muted-foreground text-xs">
                  {t("examples.expected")}
                </dt>
                <dd className="whitespace-pre-wrap break-words">{row.expected}</dd>
              </dl>
              {row.source_incomplete && (
                <p className="text-muted-foreground text-sm">
                  {t("examples.incomplete")}
                </p>
              )}
              <Link
                className="text-sm underline"
                to={`/sessions/${encodeURIComponent(row.session_pk)}?event=${encodeURIComponent(row.source_event)}`}
              >
                {t("examples.source")}
              </Link>
            </CardContent>
          </Card>
        ))}
        {rows?.length === 20 && (
          <Button
            variant="outline"
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set("before", String(rows[rows.length - 1].position));
              setParams(next);
            }}
          >
            {t("examples.next")}
          </Button>
        )}
      </main>
    </BaseLayout>
  );
}
