import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/RegisterForm";
import { getCurrentDoctorSession } from "@/lib/auth";
import { PRODUCT_NAME } from "@/lib/constants";

export default async function RegisterPage() {
  const session = await getCurrentDoctorSession();

  if (session?.user?.id) {
    redirect("/dashboard");
  }

  return (
    <main className="auth-page">
      <section className="auth-panel" aria-labelledby="register-title">
        <div className="brand-lockup">
          <span className="brand-mark">AI</span>
          <div>
            <p className="eyebrow">Cadastro médico</p>
            <h1 id="register-title">{PRODUCT_NAME}</h1>
          </div>
        </div>
        <RegisterForm />
      </section>
    </main>
  );
}
