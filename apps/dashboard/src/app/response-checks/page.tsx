import { useEffect, useRef, useState, type FormEvent } from "react";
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
import { createTimeRange } from "@/lib/time-range";
import {
  advance,
  loadCheckpoint,
  openCheckpoint,
  saveCheckpoint,
  type SavedCheck,
} from "./checkpoint";
import { classify, preview, readText } from "./coverage";
import { Sample } from "./samples";

export default function ResponseChecksPage() {
  const { t } = useI18n();
  const owner = "standalone";
  return (
    <BaseLayout title={t("check.title")}>
      <CheckPanel owner={owner} />
    </BaseLayout>
  );
}

function CheckPanel({ owner }: { owner: string }) {
  const { t, formatNumber, formatDateTime } = useI18n();
  const [form, setForm] = useState(() => ({
    ...createTimeRange("custom"),
    model: "",
    code: "",
  }));
  const [saved, setSaved] = useState<SavedCheck | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<"preview" | "run" | "reset" | null>(null);
  const [error, setError] = useState("");
  const db = useRef<IDBDatabase | null>(null);
  const action = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    async function restore() {
      const connection = await openCheckpoint(owner);
      if (!active) {
        connection.close();
        return;
      }
      db.current = connection;
      const check = await loadCheckpoint(connection);
      if (active) {
        setSaved(check);
        setReady(true);
      }
    }
    void restore().catch((cause: Error) => {
      if (active) setError(cause.message);
    });
    return () => {
      active = false;
      action.current?.abort();
      db.current?.close();
      db.current = null;
    };
  }, [owner]);

  async function perform(
    kind: NonNullable<typeof busy>,
    work: (connection: IDBDatabase, signal: AbortSignal) => Promise<void>,
  ) {
    if (!db.current || action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(kind);
    setError("");
    try {
      await work(db.current, controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      action.current = null;
      setBusy(null);
    }
  }

  function prepare(e: FormEvent) {
    e.preventDefault();
    const from = new Date(form.from);
    const to = new Date(form.to);
    if (!(from < to) || !form.model.trim() || !form.code.trim()) {
      setError(t("check.invalid"));
      return;
    }
    void perform("preview", async (connection, signal) => {
      const manifest = await preview(
        {
          from: from.toISOString(),
          to: to.toISOString(),
          model: form.model.trim(),
          code: form.code.trim(),
        },
        signal,
      );
      signal.throwIfAborted();
      const progress = {
        run: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
        checked: 0,
        matched: 0,
        skipped: 0,
      };
      await saveCheckpoint(connection, null, progress, manifest);
      setSaved({ manifest, progress });
    });
  }

  function run() {
    if (!saved) return;
    const { manifest } = saved;
    let progress = saved.progress;
    void perform("run", async (connection, signal) => {
      while (progress.checked < manifest.ids.length) {
        signal.throwIfAborted();
        const text = await readText(manifest.ids[progress.checked], signal);
        signal.throwIfAborted();
        const next = advance(progress, classify(text, manifest.scope.code));
        await saveCheckpoint(connection, progress, next);
        progress = next;
        setSaved({ manifest, progress });
      }
    });
  }

  function reset() {
    if (!saved) return;
    if (
      saved.progress.checked < saved.manifest.ids.length &&
      !window.confirm(t("check.discard"))
    )
      return;
    void perform("reset", async (connection) => {
      await saveCheckpoint(connection, saved.progress, null);
      setSaved(null);
    });
  }

  const remaining = saved ? saved.manifest.ids.length - saved.progress.checked : 0;
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 px-4 lg:px-6">
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {!saved ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>{t("check.scope")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={prepare} className="grid gap-5 sm:grid-cols-2">
              {(["from", "to", "model", "code"] as const).map((key) => (
                <label key={key} className="grid min-w-0 gap-2 text-sm font-medium">
                  {t(key === "code" ? "check.code" : `common.${key}`)}
                  <Input
                    required
                    type={key === "from" || key === "to" ? "datetime-local" : "text"}
                    value={form[key]}
                    disabled={!!busy}
                    onChange={(event) =>
                      setForm({ ...form, [key]: event.target.value })
                    }
                  />
                </label>
              ))}
              <Button
                type="submit"
                className="justify-self-start"
                disabled={!ready || !!busy}
              >
                {t(busy === "preview" ? "check.preparing" : "check.preview")}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle>
                {t("check.size", { count: formatNumber(saved.manifest.ids.length) })}
              </CardTitle>
              <p className="text-muted-foreground break-words text-sm">
                {formatDateTime(saved.manifest.scope.from)} –{" "}
                {formatDateTime(saved.manifest.scope.to)} · {saved.manifest.scope.model}{" "}
                · {t("check.code")} <code>{saved.manifest.scope.code}</code>
              </p>
            </CardHeader>
            <CardContent className="grid gap-5">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {(["checked", "matched", "skipped", "remaining"] as const).map(
                  (key) => (
                    <div key={key}>
                      <dt className="text-muted-foreground text-sm">
                        {t(`check.${key}`)}
                      </dt>
                      <dd className="text-2xl font-semibold tabular-nums">
                        {formatNumber(
                          key === "remaining" ? remaining : saved.progress[key],
                        )}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
              <div className="flex flex-wrap gap-2">
                {busy === "run" ? (
                  <Button onClick={() => action.current?.abort()}>
                    {t("check.pause")}
                  </Button>
                ) : (
                  remaining > 0 && (
                    <Button disabled={!!busy} onClick={run}>
                      {t(saved.progress.checked ? "check.resume" : "check.start")}
                    </Button>
                  )
                )}
                <Button disabled={!!busy} variant="outline" onClick={reset}>
                  {t("check.new")}
                </Button>
              </div>
            </CardContent>
          </Card>
          {saved.manifest.samples.length > 0 && (
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle>{t("check.samples")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul>
                  {saved.manifest.samples.map((sample) => (
                    <Sample key={sample.id} owner={owner} sample={sample} />
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
