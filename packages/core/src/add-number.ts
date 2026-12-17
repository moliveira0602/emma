// Operação da plataforma: associa um número telefónico a uma organização.
// uso: tsx --env-file=.env packages/core/src/add-number.ts <email-do-dono> <+E164> [+E164-de-reserva]
import { closePool, getPool } from "./db.ts";
const [email, number, fallback] = process.argv.slice(2);
if (!email || !/^\+\d{8,15}$/.test(number ?? "")) throw new Error("uso: add-number <email> <+E164> [+E164 reserva]");
const m = await getPool().query("select m.organization_id from memberships m join users u on u.id=m.user_id where u.email=$1", [email.toLowerCase()]);
if (!m.rows[0]) throw new Error("utilizador não encontrado");
await getPool().query("insert into phone_numbers(organization_id,e164,fallback_e164) values($1,$2,$3) on conflict (e164) do update set organization_id=excluded.organization_id, fallback_e164=excluded.fallback_e164",
  [m.rows[0].organization_id, number, fallback ?? null]);
console.log(`número ${number} associado`);
await closePool();
