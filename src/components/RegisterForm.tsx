"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { Building2, LockKeyhole, Mail, Ticket, UserPlus, UserRound } from "lucide-react";
import { registerFormSchema, type RegisterFormValues } from "@/lib/form-schemas";
import { PRODUCT_NAME } from "@/lib/constants";

async function readApiMessage(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || "Ocorreu uma falha inesperada.";
  } catch {
    return "Ocorreu uma falha inesperada.";
  }
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      organizationName: `Consultório ${PRODUCT_NAME}`
    }
  });

  async function submitRegister(values: RegisterFormValues) {
    setError("");

    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values)
    });

    if (!response.ok) {
      setError(await readApiMessage(response));
      return;
    }

    router.push("/login");
  }

  return (
    <form className="login-form" onSubmit={handleSubmit(submitRegister)}>
      <label>
        <span>Nome do médico</span>
        <div className="input-with-icon">
          <UserRound aria-hidden size={18} />
          <input autoComplete="name" type="text" {...register("name")} />
        </div>
        {errors.name?.message ? <p className="form-error">{errors.name.message}</p> : null}
      </label>

      <label>
        <span>Email profissional</span>
        <div className="input-with-icon">
          <Mail aria-hidden size={18} />
          <input autoComplete="email" inputMode="email" type="email" {...register("email")} />
        </div>
        {errors.email?.message ? <p className="form-error">{errors.email.message}</p> : null}
      </label>

      <label>
        <span>Organização ou consultório</span>
        <div className="input-with-icon">
          <Building2 aria-hidden size={18} />
          <input type="text" {...register("organizationName")} />
        </div>
        {errors.organizationName?.message ? (
          <p className="form-error">{errors.organizationName.message}</p>
        ) : null}
      </label>

      <label>
        <span>Codigo de convite</span>
        <div className="input-with-icon">
          <Ticket aria-hidden size={18} />
          <input autoComplete="off" type="text" {...register("inviteCode")} />
        </div>
        {errors.inviteCode?.message ? (
          <p className="form-error">{errors.inviteCode.message}</p>
        ) : null}
      </label>

      <label>
        <span>Senha</span>
        <div className="input-with-icon">
          <LockKeyhole aria-hidden size={18} />
          <input autoComplete="new-password" type="password" {...register("password")} />
        </div>
        {errors.password?.message ? (
          <p className="form-error">{errors.password.message}</p>
        ) : null}
      </label>

      {error ? <p className="form-error">{error}</p> : null}

      <button className="primary-action full-width" disabled={isSubmitting} type="submit">
        <UserPlus aria-hidden size={18} />
        {isSubmitting ? "Cadastrando..." : "Criar conta"}
      </button>

      <Link className="secondary-link" href="/login">
        Já tenho conta
      </Link>
    </form>
  );
}
