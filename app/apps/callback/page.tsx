import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ConnectionCallback } from "@/components/apps/connection-callback";
export const metadata={referrer:"no-referrer" as const};
export default async function Callback(){if(!await getSession())redirect("/sign-in");return <ConnectionCallback/>;}
