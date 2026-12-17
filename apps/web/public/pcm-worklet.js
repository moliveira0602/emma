// junta amostras do microfone em blocos de 40 ms (PCM16, 24 kHz)
class Pcm extends AudioWorkletProcessor {
  buffer = new Int16Array(960);
  length = 0;
  process([input]) {
    for (const s of input[0] ?? []) {
      this.buffer[this.length++] = Math.max(-1, Math.min(1, s)) * 32767;
      if (this.length === this.buffer.length) { this.port.postMessage(this.buffer.slice().buffer); this.length = 0; }
    }
    return true;
  }
}
registerProcessor("pcm", Pcm);
