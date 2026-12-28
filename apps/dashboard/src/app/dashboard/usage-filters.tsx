import * as React from "react";
import type { FilterDraft } from "./usage-dashboard-model";
import { RotateCcw, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { fetchUsageSummary } from "@/api/usage";
import { useI18n } from "@/hooks/use-i18n";
import { agentFilterOptions } from "@/lib/agents";
import { resolveTimeRange } from "@/lib/time-range";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@lexmount.com/abyss-ui";
import { asFilterOptions, MultiSelectFilter } from "@/components/multi-select-filter";
import { SessionPicker } from "@/components/session-picker";
import { TimeRangeField } from "@/components/time-range-field";
import {
  agentChoices,
  modelChoices,
  providerChoices,
  platformChoices,
  rowsOfAgents,
} from "@/lib/usage-choices";

interface UsageFiltersProps {
  draft: FilterDraft;
  now?: Date;
  onDraftChange: (draft: FilterDraft) => void;
  onApply: () => void;
  onReset: () => void;
  /** Runtime needs both event sides and has its own set of applied filters. */
  runtimeChart?: React.ReactNode;
}

export function UsageFilters({
  draft,
  onDraftChange,
  onApply,
  onReset,
  now,
  runtimeChart,
}: UsageFiltersProps) {
  const { t } = useI18n();
  const update = <Field extends keyof FilterDraft>(
    field: Field,
    value: FilterDraft[Field],
  ): void => {
    onDraftChange({ ...draft, [field]: value });
  };
  const timeScope = React.useMemo(
    () => resolveTimeRange(draft.time, now, "calendar"),
    [draft.time, now],
  );
  const sessionScope = React.useMemo(
    () => ({ ...timeScope, agentName: draft.agentNames, platform: draft.platforms }),
    [timeScope, draft.agentNames, draft.platforms],
  );
  // Session choices also follow the providers and models, so only sessions
  // that used one of them are offered.
  const pickerScope = React.useMemo(
    () => ({ ...sessionScope, provider: draft.providers, model: draft.models }),
    [sessionScope, draft.providers, draft.models],
  );
  const runtime = runtimeChart !== undefined;
  const invalid =
    runtime &&
    draft.time.preset === "custom" &&
    (!timeScope.from ||
      !timeScope.to ||
      timeScope.from >= timeScope.to ||
      Date.parse(timeScope.to) - Date.parse(timeScope.from) > 367 * 86400_000);
  const title = t(runtime ? "dashboard.metric.runtime" : "dashboard.filters.title");
  // Agent, OS, provider, and model choices come from the data in the time scope,
  // so every Agent the backend reports and custom gateways are listed. Picking
  // Agents narrows the providers and models, and picking providers narrows the
  // models to the ones they served. No choice hides its own alternatives.
  const choicesQuery = useQuery({
    queryKey: ["usage-models", "dashboard-filters", timeScope],
    queryFn: () =>
      fetchUsageSummary(timeScope, {
        groupBy: ["provider", "model", "agent", "platform"],
        limit: 100_000,
      }),
    enabled: !invalid,
    staleTime: 60_000,
  });
  const choiceRows = React.useMemo(
    () => choicesQuery.data?.rows ?? [],
    [choicesQuery.data?.rows],
  );
  const agentOptions = React.useMemo(
    () => agentFilterOptions(agentChoices(choiceRows, draft.agentNames)),
    [choiceRows, draft.agentNames],
  );
  const agentRows = React.useMemo(
    () => rowsOfAgents(choiceRows, draft.agentNames),
    [choiceRows, draft.agentNames],
  );
  const platformRows = React.useMemo(
    () =>
      draft.platforms.length > 0
        ? agentRows.filter((row) => draft.platforms.includes(row.platform ?? ""))
        : agentRows,
    [agentRows, draft.platforms],
  );
  const providerOptions = React.useMemo(
    () => asFilterOptions(providerChoices(platformRows, draft.providers)),
    [platformRows, draft.providers],
  );
  const modelOptions = React.useMemo(
    () =>
      asFilterOptions(
        modelChoices(
          draft.providers.length > 0
            ? platformRows.filter(
                (row) =>
                  row.llm_provider !== undefined &&
                  draft.providers.includes(row.llm_provider),
              )
            : platformRows,
          draft.models,
        ),
      ),
    [platformRows, draft.providers, draft.models],
  );
  return (
    <Card
      role={runtime ? "region" : undefined}
      aria-label={runtime ? title : undefined}
      className={runtime ? "gap-5 shadow-none" : undefined}
    >
      <CardHeader className="flex items-center justify-between">
        <CardTitle>{title}</CardTitle>
        <CardAction className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onReset}>
            <RotateCcw className="size-4" />
            {t("common.reset")}
          </Button>
          <Button size="sm" onClick={onApply} disabled={invalid}>
            <Search className="size-4" />
            {t("common.apply")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent
        className={
          runtime
            ? "dashboard-filter-grid grid gap-4 max-sm:grid-cols-2! max-sm:data-[time-range=custom]:grid-cols-1! xl:grid-cols-6! xl:data-[time-range=custom]:grid-cols-4! 2xl:data-[time-range=custom]:grid-cols-[minmax(0,1fr)_12rem_12rem_repeat(5,minmax(0,1fr))]!"
            : "dashboard-filter-grid grid gap-4 xl:grid-cols-7! xl:data-[time-range=custom]:grid-cols-3! 2xl:data-[time-range=custom]:grid-cols-[minmax(0,1fr)_12rem_12rem_repeat(6,minmax(0,1fr))]!"
        }
        data-testid="usage-filters-grid"
        data-time-range={draft.time.preset}
      >
        <TimeRangeField
          presets={runtime ? ["24h", "7d", "30d", "custom"] : undefined}
          value={draft.time}
          onChange={(time) => update("time", time)}
        />
        <Field label={t("common.agent")}>
          <MultiSelectFilter
            label={t("common.agent")}
            options={agentOptions}
            value={draft.agentNames}
            onChange={(agentNames) => update("agentNames", agentNames)}
          />
        </Field>
        <Field label={t("dashboard.filters.platform")}>
          <MultiSelectFilter
            label={t("dashboard.filters.platform")}
            options={asFilterOptions(platformChoices(agentRows, draft.platforms))}
            value={draft.platforms}
            onChange={(value) => update("platforms", value)}
          />
        </Field>
        <Field label={t("common.provider")}>
          <MultiSelectFilter
            label={t("common.provider")}
            options={providerOptions}
            value={draft.providers}
            onChange={(providers) => update("providers", providers)}
          />
        </Field>
        <Field label={t("common.model")}>
          <MultiSelectFilter
            label={t("common.model")}
            options={modelOptions}
            value={draft.models}
            mono
            onChange={(models) => update("models", models)}
          />
        </Field>
        <Field label={t("common.session")}>
          <SessionPicker
            value={draft.sessionIds}
            scope={pickerScope}
            onChange={(sessionIds) => update("sessionIds", sessionIds)}
          />
        </Field>
        {!runtime && (
          <Field label={t("common.event")}>
            <Select
              value={draft.eventType}
              onValueChange={(value) => update("eventType", value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("common.all")}</SelectItem>
                <SelectItem value="request">{t("common.request")}</SelectItem>
                <SelectItem value="response">{t("common.response")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        )}
      </CardContent>
      {runtime && (
        <CardContent>
          {invalid ? (
            <p className="text-muted-foreground py-10 text-center text-sm" role="alert">
              {t("comparison.invalidRange")}
            </p>
          ) : (
            runtimeChart
          )}
        </CardContent>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
