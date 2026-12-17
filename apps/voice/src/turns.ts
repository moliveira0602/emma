/**
 * Deteção de turnos própria: a tolerância ao silêncio depende do que está a acontecer
 * (ditado, hesitação, frase incompleta, ritmo da pessoa). Lógica pura, testável sem áudio.
 */
const env = (k: string, d: number) => Number(process.env[k]) || d;
export const turnSettings = () => ({
  base: env("TURN_SILENCE_MS", 850),
  hesitant: env("TURN_SILENCE_HESITANT_MS", 1800),
  dictation: env("TURN_SILENCE_DICTATION_MS", 2200),
  name: env("TURN_SILENCE_NAME_MS", 1300),
  minSpeech: env("VAD_MIN_SPEECH_MS", 100),
  bargeInSpeech: env("VAD_BARGE_IN_MS", 240),
  threshold: env("VAD_THRESHOLD", 450),
});

const DICTATION_ASK = /\b(n[uú]mero|telefone|telem[oó]vel|contacto|nome|chama|apelido|e-?mail|correio|soletr\w*|number|phone|name|spell|n[uú]mero|tel[eé]fono|nombre|correo|num[eé]ro|nom|courriel)\b/i;
// números e e-mails ditam-se aos bocados; um nome sai quase de seguida
const LONG_DICTATION_ASK = /\b(n[uú]mero|telefone|telem[oó]vel|contacto|e-?mail|correio|soletr\w*|number|phone|spell|tel[eé]fono|correo|num[eé]ro|courriel)\b/i;
/** Só o que a assistente está a pedir: perguntas e pedidos («diga-me…»), não o que ela apenas menciona. */
export const asked = (text: string) => (text.match(/[^.!?]+[.!?]*/g) ?? []).filter((s) => /\?|\b(diga|dite|indique|deixe-me o|pode|tell|dígame)/i.test(s)).join(" ");
// última palavra que indica que a frase ainda não acabou
const OPEN_ENDING = /((?<!\p{L})(e|é|mas|ou|porque|que|se|de|da|do|para|com|então|entao|tipo|olhe|bem|queria|precisava|gostava|hum+|ahn?|ah|and|but|because|so|the|my|is|um+|uh+|y|pero|porque|es|mon|et|mais)|[,:\-…]|\.\.\.)\s*$/iu;
// um cumprimento sozinho costuma ser só o começo
const ONLY_GREETING = /^(\s*(ol[aá]|bom dia|boa tarde|boa noite|estou|emma|sim|hello|hi|good (morning|afternoon|evening)|hola|buen[oa]s (d[ií]as|tardes|noches))[\s,.!]*)+$/i;
const THINKING_PHRASE = /(deixe[- ]?me (pensar|ver)|um momento|um segundo|s[oó] um instante|espere|let me (think|see|check)|one moment|hold on|d[eé]jame|un momento)/i;

// perguntas a que se responde com uma palavra: não vale a pena fazer esperar
const SHORT_ANSWER = /(^|[.!?]\s*)(quer|prefere|posso|confirma|[eé] |est[aá] |tem |j[aá] |é mesmo|would you|do you|is it|quiere|prefiere)[^.!?]*\?\s*$| ou [^.!?]*\?\s*$/i;
export function patience(ctx: { assistant: string; caller: string; voicedMs?: number }, s = turnSettings(), bonus = 0): number {
  const said = ctx.caller.trim().replace(/(?<!\.)[.!]$/, "");
  const digits = said.replace(/\D/g, "").length;
  const complete = digits >= 9 || /@\S+\.\w{2,}/.test(said);
  if (THINKING_PHRASE.test(said)) return Math.max(s.dictation, 3000);
  const question = asked(ctx.assistant);
  if (!complete && digits > 0 && digits < 9) return s.dictation + bonus;
  if (!complete && DICTATION_ASK.test(question) && said.split(/\s+/).length < 9)
    return (LONG_DICTATION_ASK.test(question) ? s.dictation : s.name) + bonus;
  if (!complete && (ONLY_GREETING.test(said) || OPEN_ENDING.test(said) || DICTATION_ASK.test(said))) return s.hesitant + bonus;
  // ainda sem texto e com muito pouca fala: provavelmente é só o começo («então…», «olá…»)
  if (!said && (ctx.voicedMs ?? Infinity) < 1500 && !SHORT_ANSWER.test(ctx.assistant.trim())) return Math.max(s.base, s.hesitant - 300) + bonus;
  return s.base + bonus;
}

export class TurnDetector {
  speaking = false;
  /** fala acumulada no turno atual, sem os silêncios */
  voicedMs = 0;
  private loud = 0;
  private quiet = 0;
  private floor = 80;
  constructor(private settings = turnSettings()) {}

  /** um bloco de áudio: volume e duração; devolve o que mudou */
  push(rms: number, ms: number, assistantPlaying: boolean, silenceAllowed: () => number): "start" | "end" | null {
    // enquanto a assistente toca, exige mais volume e duração para não reagir ao próprio eco
    const threshold = Math.max(this.settings.threshold, this.floor * 3) * (assistantPlaying ? 1.6 : 1);
    const voiced = rms > threshold;
    if (!this.speaking) {
      if (!voiced) { this.loud = 0; this.floor = Math.min(600, this.floor * 0.95 + rms * 0.05); return null; }
      this.loud += ms;
      if (this.loud < (assistantPlaying ? this.settings.bargeInSpeech : this.settings.minSpeech)) return null;
      this.speaking = true;
      this.quiet = 0;
      this.voicedMs = this.loud;
      return "start";
    }
    // histerese: dentro de um turno, sons mais fracos ainda contam como fala
    if (rms > threshold * 0.6) { this.quiet = 0; this.voicedMs += ms; } else this.quiet += ms;
    if (this.quiet < silenceAllowed()) return null;
    this.speaking = false;
    this.loud = 0;
    return "end";
  }
}
