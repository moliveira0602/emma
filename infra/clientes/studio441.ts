// Preenche uma organização com a informação pública do Studio 4:41 (site 441.studio), para simulação.
// uso: tsx --env-file=.env infra/clientes/studio441.ts "441 Studio"
import { addDocument, closePool, getPool, withOrg } from "../../packages/core/src/index.ts";

export async function configureStudio441(orgId: string) {
  const services = [
    ["Branding e identidade visual", "Estratégia, logótipo, tipografia, cores e orientações de marca.", ["marca", "logotipo", "logo", "identidade visual", "identidade", "branding", "rebranding"],
      "Branding e identidade visual: o Studio 4:41 faz estratégia de marca, logótipo, tipografia, sistema de cores, aplicações da marca e orientações de utilização. O logótipo faz parte de um sistema maior. Também é possível trabalhar uma marca que já existe, definindo o que preservar, ajustar ou redesenhar."],
    ["Criação de websites", "Design e desenvolvimento de websites para computador e telemóvel.", ["site", "website", "pagina", "landing page", "loja online"],
      "Criação de websites: estrutura de conteúdos, design adaptado a computador e telemóvel, desenvolvimento, integração de conteúdos e preparação para pesquisa e publicação. O website pode ter vários idiomas. A forma de atualizar os conteúdos depois da entrega é definida no início."],
    ["Plataformas à medida", "Plataformas, sistemas e integrações desenhados para a operação de cada equipa.", ["plataforma", "aplicacao", "app", "sistema", "software", "integracao", "automatizacao"],
      "Plataformas à medida: definição de percursos e funcionalidades prioritárias, arquitetura da informação, design de interface, desenvolvimento e integrações. Não é preciso construir tudo de uma vez: pode ser feito por fases. A integração com ferramentas existentes é avaliada caso a caso."],
    ["Estratégia e consultoria digital", "Objetivos, conteúdos e prioridades antes de investir em design e desenvolvimento.", ["estrategia", "consultoria", "marketing", "posicionamento", "redes sociais"],
      "Estratégia de marca e consultoria digital: leitura do contexto e dos objetivos, organização das necessidades, prioridades e próximos passos. Pode ser a primeira etapa de um projeto e serve marcas novas ou já existentes. Para a primeira conversa ajuda trazer o contexto, o objetivo, os materiais existentes e as principais dificuldades."],
  ] as const;
  const docs: [string, string][] = [
    ["Sobre o Studio 4:41", "O Studio 4:41 é um estúdio independente de design, tecnologia e estratégia, sediado em Olhão, no Algarve. Trabalha com marcas, empresas e instituições em Portugal e no estrangeiro. A ideia da casa é levar do ruído à clareza. O fundador e Creative Developer é Marcos Oliveira."],
    ["Serviços do studio: o que fazemos", "O Studio 4:41 faz branding e identidade visual, criação de websites, plataformas à medida e estratégia e consultoria digital, pensados em conjunto."],
    ...services.map((s) => [s[0], s[3]] as [string, string]),
    ["Orçamento, preços e prazos: quanto custa e quanto tempo demora", "Não há tabela de preços. Depois de conhecer o contexto, os objetivos e os materiais necessários, o studio define o âmbito, as entregas, o prazo e a proposta."],
    ["Como trabalhamos: processo do projeto", "Quatro passos: percebemos o objetivo, planeamos a solução, construímos e lançamos, acompanhamos e otimizamos."],
    ["Contactos do studio: email, telefone, website e localização", "Email info@441.studio. Telefone +351 966 702 863. Website 441.studio. Instagram 441.studio. O studio fica em Olhão, no Algarve."],
    ["Trabalhos e portfólio do studio", "Entre os projetos do portfólio estão Anchor Language Center, ORCA, Mérida, VSC 1922, Febaju e Art Poke Bowl. O portfólio completo está em 441.studio."],
  ];
  await withOrg(orgId, async (db) => {
    await db.query("update organizations set name='Studio 4:41', sector='geral', team_email=coalesce(team_email,'contacto@441.studio')");
    await db.query("update services set active=false");
    for (const [name, description, keywords] of services)
      await db.query(`insert into services(organization_id,name,description,duration_min,keywords) values($1,$2,$3,30,$4)
        on conflict (organization_id,name) do update set active=true, description=excluded.description, keywords=excluded.keywords`,
        [orgId, name, description, keywords]);
    if (!(await db.query("select 1 from professionals where name='Marcos Oliveira'")).rowCount)
      await db.query("insert into professionals(organization_id,name,role_title,areas,phone_e164,email) values($1,'Marcos Oliveira','Fundador e Creative Developer',$2,'+351966702863','info@441.studio')",
        [orgId, services.map((s) => s[0])]);
    await db.query(`update assistants set name='Emma', formality='neutro', style='calorosa, próxima e descontraída, sem perder o profissionalismo',
      greeting='Studio 4:41, {saudacao}! Fala a Emma, a assistente virtual do estúdio. Em que posso ajudar?',
      after_hours_greeting='Studio 4:41, {saudacao}! Fala a Emma, a assistente virtual do estúdio. Já fechámos, mas posso tomar nota.',
      farewell='Obrigada pelo contacto. Até breve!',
      preferred_expressions='Diz «quatro quarenta e um» para 4:41. Fala em «reunião» e «projeto».',
      forbidden_expressions='Consulta, escritório, informações aprovadas'`);
    await db.query("update pipeline_stages set label='Reunião agendada' where key='scheduled'");
    await db.query("update pipeline_stages set label='Reunião realizada' where key='done'");
    for (const [title, content] of docs) {
      if ((await db.query("select 1 from knowledge_documents where title=$1", [title])).rowCount) continue;
      const id = await addDocument(db, orgId, { type: "manual", origin: "441.studio", title, content });
      await db.query("update knowledge_documents set status='approved', approved_at=now() where id=$1", [id]);
    }
  });
}

if (process.argv[1]?.endsWith("studio441.ts")) {
  const found = await getPool().query("select id from organizations where name=$1 or name='Studio 4:41'", [process.argv[2] ?? "441 Studio"]);
  if (found.rowCount !== 1) throw new Error("organização não encontrada (ou há várias com esse nome)");
  await configureStudio441(found.rows[0].id);
  console.log("Studio 4:41 configurado");
  await closePool();
}
