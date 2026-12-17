"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Field, Form } from "@/components/ui";

export default function Entrar() {
  const [register, setRegister] = useState(false);
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <h1 className="font-serif text-4xl">Emma</h1>
      <p className="mb-8 mt-2 text-sm text-muted">Secretariado telefónico para escritórios.</p>
      <Form key={String(register)} submit={register ? "Criar escritório" : "Entrar"} onSubmit={async (f) => {
        await api(register ? "/auth/register" : "/auth/login", "POST", Object.fromEntries(f));
        location.href = "/";
      }}>
        {register && <><Field label="Escritório"><input name="organization" required minLength={2} className="field" /></Field>
          <Field label="O seu nome"><input name="name" required minLength={2} className="field" /></Field></>}
        <Field label="E-mail"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
        <Field label="Palavra-passe"><input name="password" type="password" required minLength={register ? 10 : 1} autoComplete={register ? "new-password" : "current-password"} className="field" /></Field>
      </Form>
      <button onClick={() => setRegister(!register)} className="mt-6 text-left text-sm text-muted underline">
        {register ? "Já tenho conta" : "Criar um novo escritório"}
      </button>
    </main>
  );
}
