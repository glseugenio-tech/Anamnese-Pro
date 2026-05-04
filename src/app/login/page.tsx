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
    <main className="auth-page login-split-page">
      <section className="auth-panel login-sidebar" aria-labelledby="login-title">
        <div className="brand-lockup">
          <span className="brand-mark">AP</span>
          <div>
            <p className="eyebrow">Healthtech SaaS</p>
            <h1 id="login-title">Acessar conta</h1>
          </div>
        </div>
        <LoginForm />
      </section>
      <section className="login-brand-showcase" aria-label={PRODUCT_NAME}>
        <div className="login-brand-top">
          <span className="brand-mark login-brand-mark">AP</span>
          <p className="eyebrow">Documentacao clinica assistida</p>
        </div>
        <h2>{PRODUCT_NAME}</h2>
      </section>
    </main>
  );
}
