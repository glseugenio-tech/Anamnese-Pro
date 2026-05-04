"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { LockKeyhole, LogIn, Mail } from "lucide-react";
import { loginFormSchema, type LoginFormValues } from "@/lib/form-schemas";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema)
  });

  async function submitLogin(values: LoginFormValues) {
    setError("");

    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(values)
    });

    if (!response.ok) {
      setError("Email ou senha inválidos.");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form className="login-form" onSubmit={handleSubmit(submitLogin)}>
      <label>
        <span>Email profissional</span>
        <div className="input-with-icon">
          <Mail aria-hidden size={18} />
          <input
            autoComplete="email"
            inputMode="email"
            type="email"
            {...register("email")}
          />
        </div>
        {errors.email?.message ? <p className="form-error">{errors.email.message}</p> : null}
      </label>

      <label>
        <span>Senha</span>
        <div className="input-with-icon">
          <LockKeyhole aria-hidden size={18} />
          <input
            autoComplete="current-password"
            type="password"
            {...register("password")}
          />
        </div>
        {errors.password?.message ? (
          <p className="form-error">{errors.password.message}</p>
        ) : null}
      </label>

      {error ? <p className="form-error">{error}</p> : null}

      <button className="primary-action full-width" disabled={isSubmitting} type="submit">
        <LogIn aria-hidden size={18} />
        {isSubmitting ? "Entrando..." : "Entrar"}
      </button>

      <p className="login-hint">Acesso restrito a medicos convidados.</p>
      <Link className="secondary-link" href="/register">
        Criar cadastro médico
      </Link>
    </form>
  );
}
