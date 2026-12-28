import { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { z } from "zod";
import { widgetOwner, widgetError, widgetJson } from "@/lib/widgets/http";
import { AgentRuntimeError } from "@/lib/agent-runtime/errors";
import { arrange, appearanceSchema, backgroundSchema, cellSchema, overlaps, type Cell } from "@/lib/widgets/design";

const inputSchema = z.object({
  cells: z.array(cellSchema).max(500).optional(),
  background: backgroundSchema.optional(),
  widget: z.object({ id: z.string().uuid(), appearance: appearanceSchema.nullable() }).strict().optional(),
}).strict().refine(body => body.cells !== undefined || body.background !== undefined || body.widget !== undefined);

export async function GET(request: NextRequest) {
  try {
    const owner = await widgetOwner(request);
    const [row] = await db.execute(sql`SELECT background FROM dashboards WHERE owner_id=${owner}`);
    return widgetJson({ background: row?.background ?? null });
  } catch (error) { return widgetError(error); }
}

export async function PATCH(request: NextRequest) {
  try {
    const owner = await widgetOwner(request, true);
    const body = inputSchema.parse(await request.json());
    await db.transaction(async tx => {
      const [dashboard] = await tx.execute(sql`SELECT id FROM dashboards WHERE owner_id=${owner} FOR UPDATE`);
      if (!dashboard) throw new AgentRuntimeError("DASHBOARD_REQUIRED", "Create a dashboard first.", 409);
      const rows = await tx.execute(sql`SELECT id,grid_cell FROM widgets WHERE dashboard_id=${dashboard.id}::uuid AND owner_id=${owner} AND deleted_at IS NULL FOR UPDATE`);
      const ids = new Set(rows.map(row => String(row.id)));
      if (body.widget && !ids.has(body.widget.id)) throw new AgentRuntimeError("WIDGET_NOT_FOUND", "Widget not found.", 404);
      if (body.cells) {
        if (body.cells.length !== ids.size || new Set(body.cells.map(cell => cell.id)).size !== ids.size || body.cells.some(cell => !ids.has(cell.id))) {
          throw new AgentRuntimeError("LAYOUT_CHANGED", "Widgets changed. Reload the dashboard before saving its layout.", 409);
        }
        for (const row of rows) {
          const old = row.grid_cell as Cell | null;
          const next = body.cells.find(cell => cell.id === String(row.id))!;
          if (old?.locked && next.locked && (old.x !== next.x || old.y !== next.y || old.w !== next.w || old.h !== next.h)) {
            throw new AgentRuntimeError("WIDGET_LOCKED", "Unlock the widget before moving or resizing it.", 409);
          }
        }
        const locked = body.cells.filter(cell => cell.locked);
        if (locked.some((cell, index) => locked.slice(index + 1).some(other => overlaps(cell, other)))) {
          throw new AgentRuntimeError("LOCKED_WIDGET_OVERLAP", "Locked widgets cannot overlap. Unlock a widget to move it.", 409);
        }
        const arranged = z.array(cellSchema).parse(arrange(body.cells));
        for (const cell of arranged) await tx.execute(sql`UPDATE widgets SET grid_cell=${JSON.stringify(cell)}::jsonb,updated_at=now() WHERE id=${cell.id}::uuid AND owner_id=${owner}`);
      }
      if (body.widget) await tx.execute(sql`UPDATE widgets SET appearance=${JSON.stringify(body.widget.appearance)}::jsonb,updated_at=now() WHERE id=${body.widget.id}::uuid AND owner_id=${owner}`);
      if (body.background) await tx.execute(sql`UPDATE dashboards SET background=${JSON.stringify(body.background)}::jsonb,updated_at=now() WHERE id=${dashboard.id}::uuid AND owner_id=${owner}`);
    });
    return widgetJson({ saved: true });
  } catch (error) { return widgetError(error); }
}
