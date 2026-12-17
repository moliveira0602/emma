"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Field, Form, Logo, ThemeToggle } from "@/components/ui";

export default function Entrar() {
  const [register, setRegister] = useState(false);
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <h1><Logo className="w-56" /></h1>
      <p className="mt-5 text-lg font-bold">A inteligência de saber ouvir.</p>
      <p className="mb-8 mt-1 text-sm text-muted">Secretariado telefónico para prestadores de serviços.</p>
      <Form key={String(register)} submit={register ? "Criar conta" : "Entrar"} onSubmit={async (f) => {
        await api(register ? "/auth/register" : "/auth/login", "POST", Object.fromEntries(f));
        location.href = "/";
      }}>
        {register && <><Field label="Nome do negócio"><input name="organization" required minLength={2} className="field" /></Field>
          <Field label="O seu nome"><input name="name" required minLength={2} className="field" /></Field></>}
        <Field label="E-mail"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
        <Field label="Palavra-passe"><input name="password" type="password" required minLength={register ? 10 : 1} autoComplete={register ? "new-password" : "current-password"} className="field" /></Field>
      </Form>
      <button onClick={() => setRegister(!register)} className="mt-6 text-left text-sm text-muted underline">
        {register ? "Já tenho conta" : "Criar uma nova conta"}
      </button>
      <ThemeToggle className="absolute right-4 top-4 border border-line hover:border-deep" />
    </main>
  );
}
