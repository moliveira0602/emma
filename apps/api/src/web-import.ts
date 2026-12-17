import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function isPrivate(ip: string) {
  if (ip.includes(":")) return /^(::1?$|f[cd]|fe[89ab]|::ffff:)/i.test(ip);
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168);
}

/** Obtém o texto de uma página pública, sem permitir pedidos à rede interna. */
export async function fetchPublicPage(raw: string) {
  let url = new URL(raw);
  for (let hop = 0; hop < 4; hop++) {
    if (!["http:", "https:"].includes(url.protocol) || (url.port && !["80", "443"].includes(url.port))) throw new Error("Endereço não permitido");
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
    if (ips.some(isPrivate)) throw new Error("Endereço não permitido");
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { "user-agent": "EmmaImport/0.1", accept: "text/html,text/plain" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) { url = new URL(res.headers.get("location")!, url); continue; }
    if (!res.ok) throw new Error(`O site respondeu ${res.status}`);
    if (!/text\/(html|plain)/.test(res.headers.get("content-type") ?? "")) throw new Error("A página não é texto");
    const html = (await res.text()).slice(0, 1_500_000);
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1]?.trim() || url.hostname;
    const text = html.replace(/<(script|style|noscript|svg|nav|footer)[\s\S]*?<\/\1>/gi, " ").replace(/<\/(p|div|li|h\d|tr|section)>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
      .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
    if (text.length < 40) throw new Error("Não foi encontrado texto na página");
    return { title: title.slice(0, 200), text: text.slice(0, 60_000), url: url.toString() };
  }
  throw new Error("Demasiados redireccionamentos");
}
