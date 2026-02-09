
import { TARGET_SAMPLE_RATE, WAV_HEADER_SIZE } from '../constants';

/**
 * Converts a file to 8kHz 16-bit Mono PCM wrapped in a WAV container.
 */
export async function processAudioForFirmware(file: File): Promise<Uint8Array> {
  const audioCtx = new AudioContext();
  const arrayBuffer = await file.arrayBuffer();
  const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

  // Use OfflineAudioContext to resample to 8000Hz
  const offlineCtx = new OfflineAudioContext(
    1, // Mono
    Math.ceil(audioBuffer.duration * TARGET_SAMPLE_RATE),
    TARGET_SAMPLE_RATE
  );

  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start();

  const resampledBuffer = await offlineCtx.startRendering();
  const rawData = resampledBuffer.getChannelData(0);

  // Convert Float32 to Int16
  const pcmData = new Int16Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    const s = Math.max(-1, Math.min(1, rawData[i]));
    pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }

  // Create WAV Header (44 bytes)
  const wavHeader = createWavHeader(pcmData.length * 2, TARGET_SAMPLE_RATE);
  const finalBuffer = new Uint8Array(WAV_HEADER_SIZE + pcmData.length * 2);

  finalBuffer.set(new Uint8Array(wavHeader.buffer), 0);
  finalBuffer.set(new Uint8Array(pcmData.buffer), WAV_HEADER_SIZE);

  return finalBuffer;
}

function createWavHeader(dataLength: number, sampleRate: number): DataView {
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);

  /* RIFF identifier */
  writeString(view, 0, 'RIFF');
  /* file length */
  view.setUint32(4, 36 + dataLength, true);
  /* RIFF type */
  writeString(view, 8, 'WAVE');
  /* format chunk identifier */
  writeString(view, 12, 'fmt ');
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (raw) */
  view.setUint16(20, 1, true);
  /* channel count */
  view.setUint16(22, 1, true);
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */
  view.setUint32(28, sampleRate * 2, true);
  /* block align (channel count * bytes per sample) */
  view.setUint16(32, 2, true);
  /* bits per sample */
  view.setUint16(34, 16, true);
  /* data chunk identifier */
  writeString(view, 36, 'data');
  /* data chunk length */
  view.setUint32(40, dataLength, true);

  return view;
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}
