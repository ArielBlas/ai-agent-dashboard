import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

import { getPostAuthPath } from "@/lib/dashboards";

export default async function Home() {
  const session = await getSession();
  redirect(session ? await getPostAuthPath(session.user.id) : "/sign-in");
}
