import type { ChatMessage } from "@/lib/agent-chat-demo";
import type { SavedMessage } from "./contracts";
export function mergeSaved(previous:ChatMessage[], saved:SavedMessage[]):ChatMessage[] {
  const remaining=[...previous];
  for(const item of saved){
    const index=remaining.findIndex(message=>(message.persistedId||message.id)===item.id||(message.requestId===item.requestId&&message.role===item.role));
    const message:ChatMessage={id:index>=0?remaining[index].id:item.id,persistedId:item.id,position:item.position,requestId:item.requestId,conversationId:item.conversationId,createdAt:item.createdAt,role:item.role,text:item.text,status:item.status,sources:item.metadata.sources,widgetProposals:item.metadata.widgetProposals,scheduleProposals:item.metadata.scheduleProposals,appCards:item.metadata.appCards?.map(card=>(item.status==="error"||item.status==="interrupted")&&(card.status==="running"||card.status==="checking")?{...card,status:"error",message:"This task was interrupted. Verify the outcome in the app before retrying an action."}:card)};
    if(index>=0)remaining[index]=message;else remaining.push(message);
  }
  return remaining.sort((a,b)=>a.position&&b.position?(BigInt(a.position)<BigInt(b.position)?-1:BigInt(a.position)>BigInt(b.position)?1:0):a.position?-1:b.position?1:0);
}

