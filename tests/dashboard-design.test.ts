import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange,initialCells,resizeCell,overlaps,appearanceSchema,defaultAppearance,type Cell } from '../lib/widgets/design';
test('grid snapping displaces other widgets while preserving locked cells',()=>{
 const cells:Cell[]=[{id:'a',x:0,y:0,w:6,h:4,locked:true},{id:'b',x:6,y:0,w:6,h:4,locked:false},{id:'c',x:0,y:4,w:6,h:4,locked:false}];
 const result=arrange(cells,{...cells[1],x:0,y:0});assert.deepEqual(result[0],cells[0]);for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++)assert.equal(overlaps(result[i],result[j]),false);
 assert.deepEqual(arrange(result),result);
});
test('new widgets use their saved size and avoid existing locked widgets',()=>{
 const locked:Cell={id:'saved',x:0,y:0,w:12,h:7,locked:true};
 const result=initialCells([{id:'new-large',size:'large'},{id:'saved',cell:locked},{id:'new-small',size:'small'}]);
 assert.deepEqual(result.find(cell=>cell.id==='saved'),locked);
 assert.equal(result[0].w,12);assert.equal(result[0].h,7);assert.equal(result[2].w,4);assert.equal(result[2].h,3);
 for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++)assert.equal(overlaps(result[i],result[j]),false);
 assert.deepEqual(initialCells(result.map(cell=>({id:cell.id,cell}))),result);
});
test('collision handling never silently moves locked cells, even for a conflicting snapshot',()=>{
 const cells:Cell[]=[{id:'a',x:0,y:0,w:6,h:5,locked:true},{id:'b',x:0,y:0,w:6,h:5,locked:true}];
 assert.deepEqual(arrange(cells),cells);
 const moved=arrange([...cells.slice(0,1),{...cells[1],locked:false}],{...cells[1],locked:false,y:0});
 assert.deepEqual(moved[0],cells[0]);assert.equal(moved[1].y,5);
});
test('appearance validation rejects unsafe images and unbounded styling',()=>{
 assert.ok(appearanceSchema.safeParse(defaultAppearance).success);
 assert.equal(appearanceSchema.safeParse({...defaultAppearance,radius:100}).success,false);
 assert.equal(appearanceSchema.safeParse({...defaultAppearance,background:{...defaultAppearance.background,image:'javascript:alert(1)'}}).success,false);
 assert.equal(appearanceSchema.safeParse({...defaultAppearance,background:{...defaultAppearance.background,image:'https://user:password@example.com/image'}}).success,false);
});

test('corner resizing stays bounded and preserves the opposite corner',()=>{
 const cell:Cell={id:'widget',x:4,y:100,w:6,h:5,locked:false};
 for(const corner of ['se','sw','ne','nw'] as const){
  const result=resizeCell(cell,corner.includes('w')?-50:50,corner.includes('n')?-50:50,corner);
  assert.ok(result.w>=2&&result.w<=12);assert.ok(result.h>=3&&result.h<=12);
  assert.ok(result.x>=0&&result.x+result.w<=12);assert.ok(result.y>=0);
  if(corner.includes('w'))assert.equal(result.x+result.w,cell.x+cell.w);
  if(corner.includes('n'))assert.equal(result.y+result.h,cell.y+cell.h);
 }
 assert.deepEqual(resizeCell({...cell,locked:true},50,50,'se'),{...cell,locked:true});
 const atTop=resizeCell({...cell,y:0},-50,-50,'nw');assert.equal(atTop.y,0);
});
