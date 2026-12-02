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
import { readDraft, saveExample } from "@/api/eval-examples";
import { useI18n } from "@/hooks/use-i18n";
import { turnName } from "@/lib/stream-labels";

type Source = { event: string; index?: number; turn: number };

export function ExampleCapture({ event, index, turn }: Source) {
  const [open, setOpen] = useState(false);
  const { t, formatNumber } = useI18n();
  const title = t("examples.capture", { turn: turnName(t, formatNumber, turn) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="my-2">
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {open && <DraftLoader event={event} index={index} />}
      </DialogContent>
    </Dialog>
  );
}

function DraftLoader({ event, index }: Omit<Source, "turn">) {
  const { t } = useI18n();
  const source = useQuery({
    queryKey: ["example-draft", event, index],
    queryFn: () => readDraft(event, index),
    gcTime: 0,
  });
  if (source.isError) return <p role="alert">{source.error.message}</p>;
  if (!source.data) return <p role="status">{t("examples.loading")}</p>;
  return <DraftForm event={event} initial={source.data} />;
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
      {initial.incomplete && (
        <p className="text-muted-foreground text-sm">{t("examples.incomplete")}</p>
      )}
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
