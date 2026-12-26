import type { AudioChunkPayload } from "../services/speakFlowCoreApi";

/**
 * Maximum chunk duration in seconds (safely below Sarvam Saaras v4's 30s REST limit).
 */
export const MAX_CHUNK_DURATION_SECONDS = 26;

/**
 * Target sample rate for compact mono 16-bit PCM WAV uploads.
 * 16 kHz mono 16-bit PCM = 32 KB/s (~832 KB per 26s chunk, well under backend limits).
 */
const TARGET_SAMPLE_RATE = 16000;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let pos = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }

  return new Uint8Array(buffer);
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function downmixToMono(audioBuffer: AudioBuffer): Float32Array {
  if (audioBuffer.numberOfChannels === 1) {
    return audioBuffer.getChannelData(0);
  }
  const length = audioBuffer.length;
  const mono = new Float32Array(length);
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] = (mono[i] ?? 0) + (data[i] ?? 0) / audioBuffer.numberOfChannels;
    }
  }
  return mono;
}

function resampleLinear(
  input: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(idx + 1, input.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

export interface ChunkedAudioResult {
  durationSeconds: number;
  chunks: AudioChunkPayload[];
}

/**
 * Decodes a recorded audio Blob in memory and splits it into independently
 * decodable mono 16 kHz 16-bit PCM WAV chunks safely under 26 seconds each.
 */
export async function chunkAudioBlobToWav(
  blob: Blob,
  maxChunkSeconds = MAX_CHUNK_DURATION_SECONDS,
): Promise<ChunkedAudioResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("This browser does not support Web Audio decoding.");
  }

  const audioCtx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    const mono = downmixToMono(decoded);
    const resampled = resampleLinear(mono, decoded.sampleRate, TARGET_SAMPLE_RATE);
    const durationSeconds = Number((resampled.length / TARGET_SAMPLE_RATE).toFixed(2));
    const maxSamples = Math.max(TARGET_SAMPLE_RATE, Math.floor(maxChunkSeconds * TARGET_SAMPLE_RATE));

    const chunks: AudioChunkPayload[] = [];
    for (let start = 0, idx = 0; start < resampled.length; start += maxSamples, idx++) {
      const end = Math.min(start + maxSamples, resampled.length);
      const slice = resampled.subarray(start, end);
      const wavBytes = encodeMonoWav(slice, TARGET_SAMPLE_RATE);
      chunks.push({
        audioBase64: bytesToBase64(wavBytes),
        fileName: `speakflow-chunk-${idx + 1}.wav`,
        mimeType: "audio/wav",
        offsetSeconds: Number((start / TARGET_SAMPLE_RATE).toFixed(2)),
      });
    }

    if (chunks.length === 0) {
      throw new Error("Recorded audio appears to be empty.");
    }

    return { durationSeconds, chunks };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

