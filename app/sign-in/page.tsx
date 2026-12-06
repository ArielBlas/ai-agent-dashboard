import { redirect } from "next/navigation";
import { getPostAuthPath } from "@/lib/dashboards";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/auth/auth-form";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await getSession();
  if (session) redirect(await getPostAuthPath(session.user.id));
  const { error } = await searchParams;
  return <AuthForm mode="sign-in" initialError={error ? "Sign-in could not be completed. Please try again." : undefined} />;
}
