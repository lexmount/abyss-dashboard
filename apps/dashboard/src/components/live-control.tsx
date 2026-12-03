import * as React from "react";
import { RefreshCw } from "lucide-react";
import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@lexmount.com/abyss-ui";
import { useI18n } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";

/**
 * Turns the page's auto refresh on or off, beside the time the shown data
 * was last loaded. The icon turns while data loads, always to the end of a
 * whole turn, so a load that comes back at once still shows; turning it on
 * loads at once.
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
  if (refreshing && !turning) {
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
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={enabled}
            aria-label={action}
            className={cn(
              "size-8",
              enabled ? "bg-accent text-foreground" : "text-muted-foreground",
            )}
            onClick={() => onEnabledChange(!enabled)}
          >
            <RefreshCw
              className={cn(
                "size-4",
                turning && "animate-spin motion-reduce:animate-none",
              )}
              onAnimationIteration={() => {
                if (!refreshing) {
                  setTurning(false);
                }
              }}
            />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{action}</TooltipContent>
      </Tooltip>
    </div>
  );
}
