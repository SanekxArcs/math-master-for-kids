import { useState } from "react";
import { useConvex, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, Loader2, X } from "lucide-react";
import { api } from "@convex/_generated/api";
import { secondaryActionClass } from "@/game/GameDialog";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyNote } from "./charts";
import { useI18n } from "@/i18n/useI18n";

type Row = FunctionReturnType<typeof api.parent.history>["rows"][number];
const PAGE = 25;

/**
 * The full attempt log, including what they actually picked.
 *
 * Storing the shown options is what makes this useful: "they answered 7×8 as
 * 54" tells a parent what to practise, where "62% on multiplication" does not.
 */
export function HistoryTable({ token }: { token: string }) {
  const { t } = useI18n();
  const client = useConvex();
  // The first page stays live. Older ones never change, so they are read once
  // and added underneath.
  const page = useQuery(api.parent.history, { token, limit: PAGE });
  const [rows, setRows] = useState<Row[]>([]);
  const [seen, setSeen] = useState<typeof page>(undefined);
  /** Whether anything is older than the pages loaded so far; null before the first. */
  const [more, setMore] = useState<boolean | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");

  const add = (next: Row[]) => setRows((current) => {
    const byId = new Map([...current, ...next].map((row) => [row._id, row]));
    return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  });
  // New answers push rows off the live page; keeping them avoids a hole
  // between it and the older ones.
  if (page && page !== seen) {
    setSeen(page);
    const known = new Set(rows.map((row) => row._id));
    if (rows.length === 0 || page.rows.some((row) => known.has(row._id))) add(page.rows);
    else {
      // More than a page arrived at once, after offline play. Start again
      // rather than hide the ones in between.
      setRows(page.rows);
      setMore(null);
    }
  }

  const showMore = async () => {
    const oldest = rows.at(-1);
    if (!oldest) return;
    setState("loading");
    try {
      const older = await client.query(api.parent.history, { token, limit: PAGE, before: oldest.createdAt });
      add(older.rows);
      setMore(older.nextBefore !== null);
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  if (page === undefined) {
    return <EmptyNote>{t("loading")}</EmptyNote>;
  }
  if (page.rows.length === 0) {
    return <EmptyNote>{t("noHistory")}</EmptyNote>;
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[34%]">{t("colQuestion")}</TableHead>
              <TableHead>{t("colAnswered")}</TableHead>
              <TableHead className="text-right">{t("colTime")}</TableHead>
              <TableHead className="text-right">{t("colPoints")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row._id}>
                <TableCell className="font-display text-base font-bold tabular-nums">
                  {row.prompt}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    = {row.answer}
                  </span>
                </TableCell>

                <TableCell>
                  <span className="flex items-center gap-1.5 font-bold tabular-nums">
                    {/* Icon plus text: never the status colour on its own. */}
                    {row.isCorrect ? (
                      <Check className="size-4 text-correct" aria-hidden />
                    ) : (
                      <X className="size-4 text-wrong" aria-hidden />
                    )}
                    {row.given === null ? (
                      <span className="text-muted-foreground">{t("ranOutOfTime")}</span>
                    ) : (
                      row.given
                    )}
                  </span>
                  <span className="mt-0.5 flex flex-wrap gap-1 text-xs uppercase tracking-wider text-muted-foreground">
                    {row.usedHalfHalf && <span>{t("halfHalf")}</span>}
                    {row.usedVisualHint && <span>{t("usedHint")}</span>}
                    {row.mode === "type" && <span>{t("usedTyped")}</span>}
                  </span>
                </TableCell>

                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {(row.ms / 1000).toFixed(1)}s
                </TableCell>

                <TableCell
                  className={`text-right font-bold tabular-nums ${
                    row.pointsDelta >= 0 ? "text-correct" : "text-wrong"
                  }`}
                >
                  {row.pointsDelta > 0 ? `+${row.pointsDelta}` : row.pointsDelta}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {(more ?? page.nextBefore !== null) && (
        <button
          type="button"
          disabled={state === "loading"}
          className={cn(secondaryActionClass, "py-2.5 text-base disabled:opacity-60")}
          onClick={() => void showMore()}
        >
          {state === "loading" && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t(state === "failed" ? "tryAgain" : "showMore")}
        </button>
      )}
    </div>
  );
}
