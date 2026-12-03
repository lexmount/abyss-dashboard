import { useId, useState } from "react";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import {
  Badge,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@lexmount.com/abyss-ui";
import { TimeRangeField } from "@/components/time-range-field";
import { agentFilterOptions } from "@/lib/agents";
import { createTimeRange, resolveTimeRange } from "@/lib/time-range";
import { useI18n } from "@/hooks/use-i18n";

const defaults = () => ({
  q: "",
  agent: "",
  platform: "",
  customPlatform: false,
  operation: "",
  time: createTimeRange("any"),
});

function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const { t } = useI18n();
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value || "all"}
        onValueChange={(v) => onChange(v === "all" ? "" : v)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("common.all")}</SelectItem>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function FileAccessFilters({
  applied,
  onApply,
}: {
  applied: string;
  onApply: (query: string) => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const [draft, setDraft] = useState(defaults);
  const [expanded, setExpanded] = useState(false);
  const bounds = resolveTimeRange(draft.time);
  const invalid = Boolean(bounds.from && bounds.to && bounds.from >= bounds.to);
  const params = new URLSearchParams(applied);
  const active =
    ["agent", "platform", "operation"].filter((k) => params.has(k)).length +
    Number(params.has("from") || params.has("to"));
  function apply() {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({
      q: draft.q,
      agent: draft.agent,
      platform: draft.platform,
      operation: draft.operation,
      ...resolveTimeRange(draft.time),
    })) {
      if (value?.trim()) query.set(key, value.trim());
    }
    onApply(query.toString());
  }
  const canReset =
    applied !== "" ||
    Boolean(
      draft.q ||
      draft.agent ||
      draft.platform ||
      draft.customPlatform ||
      draft.operation ||
      draft.time.preset !== "any",
    );
  return (
    <form
      role="search"
      aria-label={t("files.title")}
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) apply();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:max-w-md sm:flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            className="pl-9"
            aria-label={t("files.search")}
            placeholder={t("files.search")}
            value={draft.q}
            onChange={(e) => setDraft({ ...draft, q: e.target.value })}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <SlidersHorizontal aria-hidden="true" />
          {t("dashboard.filters.title")}
          {active > 0 && <Badge variant="secondary">{active}</Badge>}
        </Button>
        <Button size="sm" type="submit" disabled={invalid}>
          {t("comparison.search")}
        </Button>
        {canReset && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(defaults());
              onApply("");
            }}
          >
            <RotateCcw aria-hidden="true" />
            {t("common.reset")}
          </Button>
        )}
      </div>
      <div id={id} hidden={!expanded}>
        {expanded && (
          <div
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            data-time-range={draft.time.preset}
          >
            <Choice
              label={t("common.agent")}
              value={draft.agent}
              onChange={(agent) => setDraft({ ...draft, agent })}
              options={agentFilterOptions([
                "claude-code",
                "claude-cli",
                "codex",
                "deepseek-harness",
                "hermes",
              ])}
            />
            <Choice
              label={t("comparison.platform")}
              value={draft.customPlatform ? "custom" : draft.platform}
              onChange={(p) =>
                setDraft({
                  ...draft,
                  customPlatform: p === "custom",
                  platform: p === "custom" ? "" : p,
                })
              }
              options={[
                ...["linux", "macos", "windows", "darwin"].map((p) => ({
                  value: p,
                  label: p,
                })),
                { value: "custom", label: t("timeRange.custom") },
              ]}
            />
            <Choice
              label={t("files.operation")}
              value={draft.operation}
              onChange={(operation) => setDraft({ ...draft, operation })}
              options={(["read", "write", "execute"] as const).map((op) => ({
                value: op,
                label: t(`files.${op}`),
              }))}
            />
            <TimeRangeField
              value={draft.time}
              onChange={(time) => setDraft({ ...draft, time })}
            />
            {draft.customPlatform && (
              <div className="grid min-w-0 gap-2">
                <Label htmlFor={id + "platform"}>{t("files.customPlatform")}</Label>
                <Input
                  id={id + "platform"}
                  value={draft.platform}
                  onChange={(e) => setDraft({ ...draft, platform: e.target.value })}
                />
              </div>
            )}
          </div>
        )}
      </div>
      {invalid && (
        <p role="alert" className="text-sm text-destructive">
          {t("files.invalidRange")}
        </p>
      )}
    </form>
  );
}
