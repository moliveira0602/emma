"use client";
/** Liga o microfone ao serviço de voz e reproduz a resposta, contando o que foi realmente ouvido. */
export async function startSimulation(url: string, onEvent: (e: any) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext({ sampleRate: 24000 });
  const ws = new WebSocket(url);
  let received = 0, next = 0, ended = false;
  let playing: AudioBufferSourceNode[] = [];
  const send = (m: object) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  const remaining = () => Math.max(0, next - ctx.currentTime) * 1000;
  const report = setInterval(() => send({ type: "played", ms: received - remaining() }), 60);

  function stop() {
    if (ended) return;
    ended = true;
    clearInterval(report);
    stream.getTracks().forEach((t) => t.stop());
    send({ type: "stop" });
    setTimeout(() => { ws.close(); void ctx.close(); }, 300);
    onEvent({ type: "closed" });
  }
  await ctx.audioWorklet.addModule("/pcm-worklet.js");
  const mic = new AudioWorkletNode(ctx, "pcm");
  ctx.createMediaStreamSource(stream).connect(mic);
  mic.port.onmessage = (e) => send({ type: "audio", data: btoa(String.fromCharCode(...new Uint8Array(e.data))) });

  ws.onmessage = (m) => {
    const e = JSON.parse(m.data);
    if (e.type === "audio") {
      const bytes = Uint8Array.from(atob(e.data), (c) => c.charCodeAt(0));
      const pcm = new Int16Array(bytes.buffer);
      const buffer = ctx.createBuffer(1, pcm.length, 24000);
      buffer.getChannelData(0).set(Float32Array.from(pcm, (s) => s / 32768));
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      // reserva de 180 ms quando a fila está vazia: absorve irregularidades da rede sem cortes
      if (next <= ctx.currentTime) {
        // a fila esgotou-se a meio de uma resposta: conta como falha audível
        if (next && ctx.currentTime - next < 1) send({ type: "underrun" });
        next = ctx.currentTime + 0.18;
      }
      source.start(next);
      next += buffer.duration;
      received += buffer.duration * 1000;
      playing.push(source);
      source.onended = () => { playing = playing.filter((s) => s !== source); };
    } else if (e.type === "clear") {
      playing.forEach((s) => s.stop());
      playing = [];
      next = 0;
      received = e.ms;
    } else if (e.type === "hangup") setTimeout(stop, remaining() + 200);
    else onEvent(e);
  };
  ws.onclose = (e) => { if (!ended) { if (e.code >= 4000 || e.code === 1011 || e.code === 1006) onEvent({ type: "error", message: "O serviço de voz recusou ou perdeu a ligação." }); stop(); } };
  return stop;
}
