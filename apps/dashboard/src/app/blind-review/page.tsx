import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
} from "@lexmount.com/abyss-ui";
import { BaseLayout } from "@/components/layouts/base-layout";
import { useI18n } from "@/hooks/use-i18n";
import {
  responseKey,
  startReview,
  vote,
  type BlindReview,
  type Choice,
  type Decision,
} from "@/api/blind-reviews";

export default function BlindReviewPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [first, setFirst] = useState(params.get("first") ?? "");
  const [second, setSecond] = useState(params.get("second") ?? "");
  const [review, setReview] = useState<BlindReview>();
  const [decision, setDecision] = useState<Decision>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const a = responseKey(first),
      b = responseKey(second);
    if (!a || !b || a === b) {
      setError(t("blind.invalid"));
      return;
    }
    await perform(async () => setReview(await startReview(a, b)));
  }

  async function perform(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function choose(choice: Choice) {
    if (review) void perform(async () => setDecision(await vote(review.id, choice)));
  }

  return (
    <BaseLayout title={t("blind.title")}>
      <div className="space-y-5 px-4 lg:px-6" aria-busy={busy}>
        {!review ? (
          <form className="max-w-2xl space-y-5" onSubmit={submit}>
            <label className="grid gap-2 text-sm font-medium">
              {t("blind.first")}
              <Input
                required
                value={first}
                onChange={(e) => setFirst(e.target.value)}
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              {t("blind.second")}
              <Input
                required
                value={second}
                onChange={(e) => setSecond(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={busy}>
              {t("blind.start")}
            </Button>
          </form>
        ) : (
          <>
            <section>
              <h2 className="text-sm font-medium text-muted-foreground">
                {t("blind.question")}
              </h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-lg">
                {review.question}
              </p>
            </section>
            <div className="grid items-stretch gap-4 md:grid-cols-2">
              {(["a", "b"] as const).map((side, index) => {
                const source = decision?.sources[index];
                return (
                  <Card key={side} className="min-w-0 shadow-none">
                    <CardHeader>
                      <CardTitle>{side.toUpperCase()}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="whitespace-pre-wrap break-words">
                        {review.answers[index]}
                      </p>
                      {source && (
                        <div className="space-y-1 border-t pt-3 text-sm">
                          <p>
                            {source.provider} · {source.model}
                          </p>
                          <Link
                            className="underline"
                            to={`/sessions/${source.session_pk}?event=${source.event_pk}&inspect=${source.event_pk}`}
                          >
                            {t("blind.open")}
                          </Link>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            {decision ? (
              <div className="flex flex-wrap items-center gap-4">
                <p role="status">
                  {t("blind.selected")} ·{" "}
                  {decision.choice === "tie"
                    ? t("blind.tie")
                    : decision.choice.toUpperCase()}
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setDecision(undefined);
                    setReview(undefined);
                    setError("");
                  }}
                >
                  {t("blind.again")}
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(["a", "b", "tie"] as const).map((choice) => (
                  <Button
                    key={choice}
                    disabled={busy}
                    variant="outline"
                    onClick={() => choose(choice)}
                  >
                    {choice === "tie"
                      ? t("blind.tie")
                      : `${t("blind.prefer")} ${choice.toUpperCase()}`}
                  </Button>
                ))}
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </BaseLayout>
  );
}
