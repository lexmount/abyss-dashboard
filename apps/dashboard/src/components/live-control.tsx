import * as React from "react";
import { RefreshCw } from "lucide-react";
import {
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@lexmount.com/abyss-ui";
import { useI18n } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";

/**
 * Turns the page's auto refresh on or off, beside the time the shown data
 * was last loaded. The icon keeps turning while it is on, and otherwise while
 * data loads; it always stops at the end of a whole turn, so a load that comes
 * back at once still shows. Turning it on loads at once.
 */
export function LiveControl({
  enabled,
  refreshing,
  updatedAt,
  onEnabledChange,
}: {
  enabled: boolean;
  refreshing: boolean;
  /** Epoch milliseconds of the latest load, or 0 before any data arrives. */
  updatedAt: number;
  onEnabledChange: (enabled: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const [turning, setTurning] = React.useState(false);
  if ((enabled || refreshing) && !turning) {
    setTurning(true);
  }
  const action = enabled ? t("dashboard.autoRefreshOff") : t("dashboard.autoRefreshOn");
  return (
    <div className="flex items-center gap-2">
      {updatedAt > 0 ? (
        <span className="text-muted-foreground text-xs tabular-nums">
          {t("dashboard.updatedAt", {
            time: new Intl.DateTimeFormat(locale, { timeStyle: "medium" }).format(
              updatedAt,
            ),
          })}
        </span>
      ) : null}
      <Tooltip>
        {/* Both set data-state, so the tooltip hangs on a wrapper and the
            toggle keeps its own for its pressed look. */}
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Toggle
              size="sm"
              pressed={enabled}
              onPressedChange={onEnabledChange}
              aria-label={action}
            >
              <RefreshCw
                className={cn(
                  "size-4",
                  turning && "animate-spin motion-reduce:animate-none",
                )}
                onAnimationIteration={() => {
                  if (!enabled && !refreshing) {
                    setTurning(false);
                  }
                }}
              />
            </Toggle>
          </span>
        </TooltipTrigger>
        <TooltipContent>{action}</TooltipContent>
      </Tooltip>
    </div>
  );
}
