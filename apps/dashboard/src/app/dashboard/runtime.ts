/** Keep two significant units on the card, without wrapping hours at midnight. */
export function formatRuntime(milliseconds: number, locale: string): string {
  const unit = (value: number, name: string) =>
    new Intl.NumberFormat(locale, {
      style: "unit",
      unit: name,
      unitDisplay: "narrow",
    }).format(value);
  if (milliseconds < 1000) return `<${unit(1, "second")}`;
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0) return unit(seconds, "second");
  if (minutes < 60)
    return [unit(minutes, "minute"), unit(seconds % 60, "second")].join(" ");
  return [unit(Math.floor(minutes / 60), "hour"), unit(minutes % 60, "minute")].join(
    " ",
  );
}

/** Use one unit for every tick and bar, including sub-second comparisons. */
export function runtimeAxis(maxMs: number, locale: string) {
  const [divisor, unit]: [number, string] =
    maxMs >= 3600000
      ? [3600000, "hour"]
      : maxMs >= 60000
        ? [60000, "minute"]
        : maxMs >= 1000
          ? [1000, "second"]
          : [1, "millisecond"];
  const ticks = new Intl.NumberFormat(locale, {
    style: "unit",
    unit,
    unitDisplay: "narrow",
  });
  return { divisor, formatTick: ticks.format };
}
