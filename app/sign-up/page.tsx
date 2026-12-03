import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/auth/auth-form";

export default async function SignUp() {
  if (await getSession()) redirect("/dashboard");
  return <AuthForm mode="sign-up" />;
}
