import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange,overlaps,appearanceSchema,defaultAppearance,type Cell } from '../lib/widgets/design';
test('grid snapping displaces other widgets while preserving locked cells',()=>{
 const cells:Cell[]=[{id:'a',x:0,y:0,w:6,h:4,locked:true},{id:'b',x:6,y:0,w:6,h:4,locked:false},{id:'c',x:0,y:4,w:6,h:4,locked:false}];
 const result=arrange(cells,{...cells[1],x:0,y:0});assert.deepEqual(result[0],cells[0]);for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++)assert.equal(overlaps(result[i],result[j]),false);
 assert.deepEqual(arrange(result),result);
});
test('appearance validation rejects unsafe images and unbounded styling',()=>{
 assert.ok(appearanceSchema.safeParse(defaultAppearance).success);
 assert.equal(appearanceSchema.safeParse({...defaultAppearance,radius:100}).success,false);
 assert.equal(appearanceSchema.safeParse({...defaultAppearance,background:{...defaultAppearance.background,image:'javascript:alert(1)'}}).success,false);
 assert.equal(appearanceSchema.safeParse({...defaultAppearance,background:{...defaultAppearance.background,image:'https://user:password@example.com/image'}}).success,false);
});
