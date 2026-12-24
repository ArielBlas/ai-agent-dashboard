import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultTiming,localInstant,nextOccurrence,cronSlots,validateTiming } from "../lib/scheduling/time";
import { ScriptedModel,assistantMessage,functionCall,modelResponse } from "@openai/agents/testing";
import { prepareAgentRun } from "../lib/agent-runtime/runner";
test("widget defaults use the user's timezone at 08:00 and 18:00",()=>{
  const timing=defaultTiming('America/New_York',new Date('2027-01-01T01:00:00Z'));assert.equal(timing.startDate,'2026-12-31');assert.equal(timing.frequency,'twice_daily');assert.deepEqual(cronSlots(timing),['0 8,18 * * *']);
  assert.equal(nextOccurrence(timing,new Date('2027-01-01T12:59:00Z'))?.toISOString(),'2027-01-01T13:00:00.000Z');
  assert.equal(nextOccurrence(timing,new Date('2027-01-01T13:01:00Z'))?.toISOString(),'2027-01-01T23:00:00.000Z');
});
test("timezone conversion rejects DST gaps, resolves folds and handles fractional offsets",()=>{
  assert.throws(()=>localInstant('2027-03-14','02:30','America/New_York'),/does not exist/);
  assert.equal(localInstant('2027-11-07','01:30','America/New_York').toISOString(),'2027-11-07T05:30:00.000Z');
  assert.equal(localInstant('2027-01-01','08:00','Asia/Kolkata').toISOString(),'2027-01-01T02:30:00.000Z');
  assert.throws(()=>localInstant('2027-02-30','08:00','UTC'),/does not exist/);
});
test("recurrences honor start date, weekdays, month boundaries and custom times",()=>{
  const base=defaultTiming('UTC',new Date('2027-01-01T00:00:00Z'));
  assert.equal(nextOccurrence({...base,startDate:'2027-02-01'},new Date('2027-01-01T00:00:00Z'))?.toISOString(),'2027-02-01T08:00:00.000Z');
  const weekly={...base,frequency:'weekly' as const,weekdays:[1,5],time:'12:15'};assert.equal(nextOccurrence(weekly,new Date('2027-01-01T13:00:00Z'))?.toISOString(),'2027-01-04T12:15:00.000Z');assert.deepEqual(cronSlots(weekly),['15 12 * * 1,5']);
  assert.equal(nextOccurrence({...base,frequency:'monthly',startDate:'2027-01-31'},new Date('2027-02-01T00:00:00Z'))?.toISOString(),'2027-03-31T08:00:00.000Z');
  assert.deepEqual(cronSlots({...base,time:'08:15',secondTime:'18:45'}),['15 8 * * *','45 18 * * *']);
});
test("one-time confirmation requires a valid future time and valid schedule settings",()=>{
  const base={...defaultTiming('UTC',new Date('2027-01-01T00:00:00Z')),frequency:'once' as const};
  assert.throws(()=>validateTiming(base,new Date('2027-01-01T08:01:00Z'),true),/future/);
  assert.throws(()=>validateTiming({...base,timezone:'Mars'}));assert.throws(()=>validateTiming({...base,frequency:'twice_daily',secondTime:'08:00'}));
  assert.equal(nextOccurrence(base,new Date('2027-01-02T00:00:00Z')),null);
});
test("unattended agents can explicitly report unavailable capabilities for review",async()=>{
  const model=new ScriptedModel([modelResponse([functionCall('report_task_issue',{reason:'The browser needs a person to sign in.'},{callId:'issue'})]),modelResponse([assistantMessage('This task needs review before it can continue.')])]);const reasons:string[]=[];
  const run=await prepareAgentRun('owner',{id:'agent',name:'Luna',avatar:'mochi',color:'#3455e9',provider:'claude',connectionType:'subscription',instructions:'',createdAt:''},{responseStyle:'concise',messages:[{role:'user',content:'Read the protected page'}]},new AbortController().signal,{apps:null,browser:null,search:null,unattended:true,readOnly:true,onAttention:reason=>reasons.push(reason),connections:{resolve:async()=>({ownerId:'owner',provider:'claude',modelId:'test',transport:'sdk-model',model,capabilities:{tools:true,reasoning:false}})}});
  try{for await(const text of run.text())assert.ok(text);}finally{await run.close();}assert.equal(reasons.length,1);assert.ok(run.tools.includes('report_task_issue'));assert.ok(!run.tools.includes('suggest_schedule'));
});
