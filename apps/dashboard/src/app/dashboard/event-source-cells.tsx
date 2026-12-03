import { ArrowRight, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, TableCell } from "@lexmount.com/abyss-ui";
import { useI18n } from "@/hooks/use-i18n";
import { shortSessionId } from "@/lib/session-id";
import { turnName } from "@/lib/stream-labels";

export function EventSourceCells({
  sessionPk,
  sessionId,
  eventId,
  turn,
}: {
  sessionPk: string;
  sessionId: string;
  eventId: string;
  turn: number | null | undefined;
}) {
  const { t, formatNumber } = useI18n();
  const sessionDetailUrl = `/sessions/${encodeURIComponent(sessionPk)}`;
  const eventDetailUrl = `${sessionDetailUrl}?event=${encodeURIComponent(eventId)}`;
  return (
    <>
      <TableCell className="overflow-hidden">
        <Link
          to={sessionDetailUrl}
          title={sessionId}
          className="text-foreground hover:text-ring inline-flex max-w-full items-center gap-1 font-mono text-xs underline-offset-4 hover:underline"
        >
          <span className="min-w-0 truncate">{shortSessionId(sessionId)}</span>
          <ExternalLink className="text-muted-foreground size-3 shrink-0" />
        </Link>
      </TableCell>
      <TableCell className="overflow-hidden">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-7 max-w-full px-2 text-xs"
        >
          <Link to={eventDetailUrl} title={t("sessions.event.locate")}>
            <span className="truncate">
              {turn !== undefined
                ? turnName(t, formatNumber, turn)
                : t("sessions.event.locate")}
            </span>
            <ArrowRight className="size-3.5 shrink-0" />
          </Link>
        </Button>
      </TableCell>
    </>
  );
}
