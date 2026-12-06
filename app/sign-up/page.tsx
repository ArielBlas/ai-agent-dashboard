import { redirect } from "next/navigation";
import { getPostAuthPath } from "@/lib/dashboards";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/auth/auth-form";

export default async function SignUp() {
  const session = await getSession();
  if (session) redirect(await getPostAuthPath(session.user.id));
  return <AuthForm mode="sign-up" />;
}
