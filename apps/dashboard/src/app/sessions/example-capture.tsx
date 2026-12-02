import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@lexmount.com/abyss-ui";
import { useNavigate } from "react-router-dom";
import { CaptureStatus } from "./capture-status";
import { readDraft, saveExample } from "@/api/eval-examples";
import { useI18n } from "@/hooks/use-i18n";
import { turnName } from "@/lib/stream-labels";

type Source = { event: string; turn: number };

/** Keep the chosen source mounted while the timeline refreshes in the background. */
export function ExampleCapture({ selected }: { selected: Source | null }) {
  const [editing, setEditing] = useState<Source | null>(null);
  const { t, formatNumber } = useI18n();
  const source = editing ?? selected;
  if (!source) return null;
  const title = t("examples.capture", { turn: turnName(t, formatNumber, source.turn) });
  return (
    <Dialog
      open={editing !== null}
      onOpenChange={(open) => setEditing(open ? selected : null)}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {editing && <DraftLoader event={editing.event} />}
      </DialogContent>
    </Dialog>
  );
}

function DraftLoader({ event }: Omit<Source, "turn">) {
  const { t } = useI18n();
  const source = useQuery({
    queryKey: ["example-draft", event],
    queryFn: () => readDraft(event),
    staleTime: Infinity,
    gcTime: 0,
  });
  if (source.data) return <DraftForm event={event} initial={source.data} />;
  if (source.isError) return <p role="alert">{source.error.message}</p>;
  return <p role="status">{t("examples.loading")}</p>;
}

function DraftForm({
  event,
  initial,
}: {
  event: string;
  initial: Awaited<ReturnType<typeof readDraft>>;
}) {
  const { t } = useI18n();
  const [dataset, setDataset] = useState("");
  const [input, setInput] = useState(initial.input);
  const [expected, setExpected] = useState("");
  const [submission] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join(""),
  );
  const navigate = useNavigate();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      saveExample(submission, { source_event: event, dataset, input, expected }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["eval-examples"] });
    },
  });
  const fieldClass =
    "border-input bg-background block w-full rounded-md border p-2 text-sm";
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined, {
          onSuccess: () => {
            void navigate(
              "/eval-examples?" + new URLSearchParams({ dataset: dataset.trim() }),
            );
          },
        });
      }}
    >
      <label className="block space-y-1">
        {t("examples.dataset")}
        <Input
          disabled={save.isPending}
          required
          value={dataset}
          maxLength={200}
          onChange={(e) => setDataset(e.target.value)}
        />
      </label>
      <label className="block space-y-1">
        {t("examples.input")}
        <textarea
          disabled={save.isPending}
          required
          className={fieldClass}
          rows={4}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      <label className="block space-y-1">
        {t("examples.expected")}
        <textarea
          disabled={save.isPending}
          required
          className={fieldClass}
          rows={3}
          value={expected}
          onChange={(e) => setExpected(e.target.value)}
        />
      </label>
      <CaptureStatus capture={initial} />
      {save.isError && <p role="alert">{save.error.message}</p>}
      <Button
        type="submit"
        disabled={
          save.isPending || !dataset.trim() || !input.trim() || !expected.trim()
        }
      >
        {t("examples.save")}
      </Button>
    </form>
  );
}
