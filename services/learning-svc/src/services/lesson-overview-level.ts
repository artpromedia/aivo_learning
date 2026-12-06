import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import { overviewLevelInputSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { generatedLessonScripts } from "@aivo/db";
import { eq } from "drizzle-orm";

export function overviewLevelForLessonCell(cell: { deliveryLevel: string; readingDemand?: string | null }): OverviewLevelInput | null {
  return readStoredOverviewLevel({
    deliveryLevel: cell.deliveryLevel,
    readingDemand: cell.readingDemand ?? null,
    source: "lesson_cell",
  });
}

export function readStoredOverviewLevel(value: unknown): OverviewLevelInput | null {
  const result = overviewLevelInputSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Fresh, cached, promoted and reserve Shell generations refer to the row that produced the lesson. */
export async function resolveServedShellOverviewCell(
  db: any,
  served: { contentSource?: string | null; generatedScriptId?: string | null },
): Promise<{ level: OverviewLevelInput | null; locale: string } | null> {
  // Authored reserve rows can carry a synthetic generation id. They have no model generation cell.
  const generated = served.contentSource === "generated" || served.contentSource === "generated_reviewed";
  if (!generated || !served.generatedScriptId ||
      !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(served.generatedScriptId)) return null;
  const [cell] = await db
    .select({
      deliveryLevel: generatedLessonScripts.deliveryLevel,
      readingDemand: generatedLessonScripts.readingDemand,
      locale: generatedLessonScripts.locale,
    })
    .from(generatedLessonScripts)
    .where(eq(generatedLessonScripts.id, served.generatedScriptId))
    .limit(1);
  return cell ? { level: overviewLevelForLessonCell(cell), locale: cell.locale } : null;
}

export async function resolveServedShellOverviewLevel(
  db: any,
  served: { contentSource?: string | null; generatedScriptId?: string | null },
): Promise<OverviewLevelInput | null> {
  return (await resolveServedShellOverviewCell(db, served))?.level ?? null;
}
