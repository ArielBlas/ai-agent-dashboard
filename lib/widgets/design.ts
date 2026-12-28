import { z } from "zod";
export const backgroundSchema=z.object({mode:z.enum(['solid','gradient','image']),color:z.string().regex(/^#[0-9a-f]{6}$/i),second:z.string().regex(/^#[0-9a-f]{6}$/i),image:z.string().max(2000).refine(s=>!s||(()=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}})())});
export const appearanceSchema=z.object({background:backgroundSchema,radius:z.number().int().min(0).max(48),padding:z.number().int().min(8).max(48),shadow:z.enum(['none','soft','strong']),border:z.string().regex(/^#[0-9a-f]{6}$/i),text:z.string().regex(/^#[0-9a-f]{6}$/i),fontSize:z.number().int().min(10).max(24),font:z.enum(['inherit','serif','monospace']),align:z.enum(['left','center','right']),title:z.boolean(),icon:z.boolean(),updated:z.boolean(),italic:z.boolean().optional()}).strict();
export const defaultAppearance=appearanceSchema.parse({background:{mode:'solid',color:'#ffffff',second:'#edf2ff',image:''},radius:19,padding:22,shadow:'soft',border:'#e1e7f2',text:'#253550',fontSize:13,font:'inherit',align:'left',title:true,icon:true,updated:true});
export type Appearance=z.infer<typeof appearanceSchema>;
export type Cell={id:string;x:number;y:number;w:number;h:number;locked:boolean};
export type ResizeCorner='se'|'sw'|'ne'|'nw';
export function resizeCell(cell:Cell,dx:number,dy:number,corner:ResizeCorner):Cell{
  if(cell.locked)return cell;
  const left=corner.includes('w'),top=corner.includes('n');
  const w=Math.max(2,Math.min(left?cell.x+cell.w:12-cell.x,cell.w+(left?-dx:dx)));
  const h=Math.max(3,Math.min(12,top?cell.y+cell.h:12,cell.h+(top?-dy:dy)));
  return {...cell,x:left?cell.x+cell.w-w:cell.x,y:top?cell.y+cell.h-h:cell.y,w,h};
}
export function initialCells(widgets:{id:string;cell?:Cell|null;size?:string}[]):Cell[]{
  return arrange(widgets.map((widget,index)=>{
    if(widget.cell)return widget.cell;
    const w=widget.size==='large'?12:widget.size==='small'?4:6;
    return {id:widget.id,x:Math.min((index%2)*6,12-w),y:Math.floor(index/2)*5,w,h:widget.size==='large'?7:widget.size==='small'?3:5,locked:false};
  }));
}
export const cellSchema=z.object({id:z.string().uuid(),x:z.number().int().min(0).max(11),y:z.number().int().min(0).max(5000),w:z.number().int().min(2).max(12),h:z.number().int().min(3).max(12),locked:z.boolean()}).strict().refine(c=>c.x+c.w<=12);
export const overlaps=(a:Cell,b:Cell)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
export function arrange(cells:Cell[],changed?:Cell):Cell[]{
  const ordered=[...cells.filter(c=>c.id!==changed?.id&&c.locked),...(changed?[changed]:[]),...cells.filter(c=>c.id!==changed?.id&&!c.locked)];const placed:Cell[]=[];
  for(const cell of ordered){const next={...cell};if(!next.locked){let collisions;while((collisions=placed.filter(p=>overlaps(p,next))).length)next.y=Math.max(...collisions.map(p=>p.y+p.h));}placed.push(next);}return cells.map(c=>placed.find(p=>p.id===c.id)!);
}
export function backgroundCss(bg:Appearance['background']){return bg.mode==='image'&&bg.image&&backgroundSchema.safeParse(bg).success?`url(${JSON.stringify(bg.image)}) center / cover`:bg.mode==='gradient'?`linear-gradient(135deg, ${bg.color}, ${bg.second})`:bg.color;}
