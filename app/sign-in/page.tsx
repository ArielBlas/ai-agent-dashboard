import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/auth/auth-form";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getSession()) redirect("/dashboard");
  const { error } = await searchParams;
  return <AuthForm mode="sign-in" initialError={error ? "Sign-in could not be completed. Please try again." : undefined} />;
}
