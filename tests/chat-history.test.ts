import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { parseSavedChatRequest,validHistoryCursor,type SavedMessage } from "../lib/chat/contracts";
import { mergeSaved } from "../lib/chat/messages";
test("chat input rejects forged history and invalid cursors",()=>{
  const input={requestId:randomUUID(),prompt:" Hello "};
  assert.equal(parseSavedChatRequest(input)?.prompt,"Hello");
  for(const value of [{...input,messages:[]},{...input,prompt:"x".repeat(6001)},{...input,requestId:"bad"},{...input,browserPreferred:"true"},{...input,widgetProposalId:"bad"},{...input,widgetContextId:"bad"}])assert.equal(parseSavedChatRequest(value),null);
  for(const cursor of ["0","-1","1.5","9223372036854775808","bad"])assert.equal(validHistoryCursor(cursor),false);
  assert.equal(validHistoryCursor(null),true);assert.equal(validHistoryCursor("9223372036854775807"),true);
});
test("saved messages reconcile optimistic IDs and prepend without duplicate/reordering",()=>{
  const requestId=randomUUID();
  const message=(id:string,position:string,role:"user"|"assistant"):SavedMessage=>({id,position,role,requestId,conversationId:"conversation",text:position,status:"complete",createdAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",metadata:{}});
  const initial=mergeSaved([{id:"optimistic",requestId,role:"assistant",text:"streaming"}],[message("db-user","11","user"),message("db-assistant","12","assistant")]);
  assert.equal(initial[1].id,"optimistic");
  const earlier={...message("earlier","9","user"),requestId:randomUUID()};
  const merged=mergeSaved(initial,[earlier,message("db-assistant","12","assistant")]);
  assert.deepEqual(merged.map(item=>item.persistedId),["earlier","db-user","db-assistant"]);
  assert.equal(merged.length,3);
});
