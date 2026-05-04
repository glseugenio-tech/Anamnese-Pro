import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { getCurrentDoctorSession } from "@/lib/auth";
import { PRODUCT_NAME } from "@/lib/constants";

export default async function LoginPage() {
  const session = await getCurrentDoctorSession();

  if (session?.user?.id) {
    redirect("/dashboard");
  }

  return (
    <main className="auth-page">
      <section className="auth-panel" aria-labelledby="login-title">
        <div className="brand-lockup">
          <span className="brand-mark">AI</span>
          <div>
            <p className="eyebrow">Healthtech SaaS</p>
            <h1 id="login-title">{PRODUCT_NAME}</h1>
          </div>
        </div>
        <LoginForm />
      </section>
    </main>
  );
}
