import type { SourceCapture } from "@/api/eval-examples";
import { useI18n } from "@/hooks/use-i18n";

/** Preserve the decoder status separately from the categories excluded by capture policy. */
export function CaptureStatus({ capture }: { capture: SourceCapture }) {
  const { t } = useI18n();
  return (
    <>
      {capture.completeness !== "complete" && (
        <p className="text-muted-foreground text-sm">
          {capture.completeness === null
            ? t("examples.unavailable")
            : t("sessions.event.incomplete", { completeness: capture.completeness })}
        </p>
      )}
      {capture.omitted.length > 0 && (
        <p className="text-muted-foreground text-sm">
          {t("sessions.event.omitted")} · {capture.omitted.join(", ")}
        </p>
      )}
    </>
  );
}
