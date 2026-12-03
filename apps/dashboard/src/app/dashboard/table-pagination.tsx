import * as React from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import {
  Button,
  CardFooter,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@lexmount.com/abyss-ui";
import { useI18n } from "@/hooks/use-i18n";
export const pageSizeOptions = [10, 20, 50] as const;

export function TablePagination({
  pagination,
  summary,
  sizes = pageSizeOptions,
  onLastPage,
  navigationBusy = false,
}: {
  pagination: {
    pageIndex: number;
    pageSize: number;
    pageCount?: number;
    hasNext?: boolean;
    totalRows: number;
    setPageIndex: (index: number) => void;
    setPageSize: (size: number) => void;
  };
  navigationBusy?: boolean;
  sizes?: readonly number[];
  onLastPage?: () => void;
  summary?: string;
}) {
  const { t, formatNumber } = useI18n();
  const canGoBack = pagination.pageIndex > 0;
  const { pageCount } = pagination;
  const canGoForward =
    pagination.hasNext ??
    (pageCount !== undefined && pagination.pageIndex + 1 < pageCount);

  return (
    <CardFooter className="flex-col gap-4 border-t pt-4 sm:flex-row sm:justify-between">
      <div className="text-muted-foreground text-sm">
        {summary ??
          t("pagination.rowsReturned", {
            count: formatNumber(pagination.totalRows),
          })}
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{t("pagination.rowsPerPage")}</span>
          <Select
            value={pagination.pageSize.toString()}
            onValueChange={(value) => pagination.setPageSize(Number(value))}
          >
            <SelectTrigger
              aria-label={t("pagination.rowsPerPage")}
              className="h-9 w-[72px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent side="top">
              {sizes.map((pageSize) => (
                <SelectItem key={pageSize} value={pageSize.toString()}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between gap-2 sm:justify-start">
          <div className="text-sm font-medium">
            {pageCount === undefined
              ? t("sessions.search.page", { page: pagination.pageIndex + 1 })
              : t("pagination.page", {
                  page: pagination.pageIndex + 1,
                  pageCount,
                })}
          </div>
          <div className="flex items-center gap-2">
            <PaginationButton
              label={t("pagination.first")}
              busy={navigationBusy}
              disabled={!canGoBack}
              className="hidden min-[360px]:inline-flex"
              onClick={() => pagination.setPageIndex(0)}
            >
              <ChevronsLeft className="size-4" />
            </PaginationButton>
            <PaginationButton
              label={t("pagination.previous")}
              busy={navigationBusy}
              disabled={!canGoBack}
              onClick={() => pagination.setPageIndex(pagination.pageIndex - 1)}
            >
              <ChevronLeft className="size-4" />
            </PaginationButton>
            <PaginationButton
              label={t("pagination.next")}
              busy={navigationBusy}
              disabled={!canGoForward}
              onClick={() => pagination.setPageIndex(pagination.pageIndex + 1)}
            >
              <ChevronRight className="size-4" />
            </PaginationButton>
            <PaginationButton
              label={t("pagination.last")}
              busy={navigationBusy}
              disabled={!canGoForward}
              className="hidden min-[360px]:inline-flex"
              onClick={
                onLastPage ??
                (() =>
                  pageCount !== undefined && pagination.setPageIndex(pageCount - 1))
              }
            >
              <ChevronsRight className="size-4" />
            </PaginationButton>
          </div>
        </div>
      </div>
    </CardFooter>
  );
}

function PaginationButton({
  label,
  busy,
  disabled,
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { label: string; busy: boolean }) {
  const [focused, setFocused] = React.useState(false);
  const unavailable = disabled || busy;
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className={`size-8 aria-disabled:opacity-50 ${className ?? ""}`}
      aria-label={label}
      {...props}
      disabled={disabled && !focused}
      aria-disabled={unavailable || undefined}
      tabIndex={disabled ? -1 : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={unavailable ? undefined : props.onClick}
    >
      {children}
    </Button>
  );
}
