// Verificação visual: três chamadas fictícias, sempre no ambiente de Simulação. Não corre nos testes.
import { addTranscript, closePool, endCall, executeTool, getPool, startCall } from "../src/index.ts";
const org = (await getPool().query("select id from organizations where name='Escritório de Demonstração' order by created_at desc limit 1")).rows[0].id;
async function demo(from: string, lines: string[], actions: [string, object][]) {
  const ctx = await startCall(org, { environment: "test", transport: "browser", from });
  for (const l of lines) await addTranscript(ctx, "caller", l);
  for (const [n, a] of actions) {
    const r = await executeTool(ctx, n, a);
    if (n === "check_availability") await executeTool(ctx, "create_appointment", { slot_id: (r as any).slots[0].slot_id, name: "Cliente Exemplo B", caller_confirmed: true });
  }
  await endCall(ctx, "completed");
}
await demo("+351900000001", ["Fui despedido na sexta-feira sem explicação e quero saber o que posso fazer."],
  [["create_contact", { name: "Cliente Exemplo A" }], ["create_lead", { description: "Despedimento na sexta-feira", stated_facts: ["Foi despedido sem explicação"], missing_info: ["Tipo de contrato"] }]]);
await demo("+351900000002", ["Preciso de uma consulta por causa do divórcio e da guarda dos filhos."],
  [["create_lead", { description: "Divórcio e guarda dos filhos", intent: "pedido_consulta" }], ["check_availability", { area: "Direito da Família" }]]);
await demo("+351900000003", ["O meu senhorio quer aumentar a renda da casa. Podem ligar-me de volta?"],
  [["create_contact", { name: "Cliente Exemplo C" }], ["request_callback", { reason: "Aumento de renda", preferred_time: "depois das 17h" }]]);
await closePool();
