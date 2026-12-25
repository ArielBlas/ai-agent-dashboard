import { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { z } from "zod";
import { widgetOwner,widgetError,widgetJson } from "@/lib/widgets/http";
import { arrange,backgroundSchema,cellSchema,type Cell } from "@/lib/widgets/design";
export async function GET(request:NextRequest){try{const owner=await widgetOwner(request);const [row]=await db.execute(sql`SELECT background FROM dashboards WHERE owner_id=${owner}`);return widgetJson({background:row?.background??null});}catch(e){return widgetError(e);}}
export async function PATCH(request:NextRequest){try{const owner=await widgetOwner(request,true);const body=z.object({cells:z.array(cellSchema).max(500).optional(),background:backgroundSchema.optional()}).strict().parse(await request.json());
  await db.transaction(async tx=>{await tx.execute(sql`SELECT id FROM dashboards WHERE owner_id=${owner} FOR UPDATE`);
    if(body.background)await tx.execute(sql`UPDATE dashboards SET background=${JSON.stringify(body.background)}::jsonb WHERE owner_id=${owner}`);
    if(body.cells){const rows=await tx.execute(sql`SELECT id,grid_cell FROM widgets WHERE owner_id=${owner} AND deleted_at IS NULL`);const ids=new Set(rows.map(r=>String(r.id)));if(body.cells.length!==ids.size||new Set(body.cells.map(c=>c.id)).size!==ids.size||body.cells.some(c=>!ids.has(c.id)))throw new Error('Reload the dashboard before saving its layout.');
      for(const row of rows){const old=row.grid_cell as Cell|null;const next=body.cells.find(c=>c.id===row.id)!;if(old?.locked&&next.locked&&(old.x!==next.x||old.y!==next.y||old.w!==next.w||old.h!==next.h))throw new Error('Unlock the widget first.');}
      for(const cell of arrange(body.cells))await tx.execute(sql`UPDATE widgets SET grid_cell=${JSON.stringify(cell)}::jsonb WHERE id=${cell.id}::uuid AND owner_id=${owner}`);
    }
  });return widgetJson({saved:true});}catch(e){return widgetError(e);}}
