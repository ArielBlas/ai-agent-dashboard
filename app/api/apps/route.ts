import { NextRequest } from "next/server";
import { appConnections } from "@/lib/apps/service";
import { appUser,appJson,appFailure } from "@/lib/apps/http";
export const runtime="nodejs";
export async function GET(request:NextRequest){try{return appJson(await appConnections(await appUser(request)));}catch(error){return appFailure(error);}}
