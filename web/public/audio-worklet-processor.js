class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // Buffer 1600 samples = 100ms at 16kHz for clean streaming
    this._buffer = new Int16Array(1600);
    this._bufferIndex = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const samples = input[0];

      for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        this._buffer[this._bufferIndex++] = s < 0 ? s * 32768 : s * 32767;

        if (this._bufferIndex >= 1600) {
          const chunk = this._buffer.slice(0, 1600);
          this.port.postMessage(chunk.buffer, [chunk.buffer]);
          this._bufferIndex = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor("pcm-processor", PCMProcessor);
