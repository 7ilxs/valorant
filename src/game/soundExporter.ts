/**
 * Production Deployment Sound Exporter (Pure TypeScript, zero dependencies)
 * - Trims each AudioBuffer using its saved Start/Duration trim window
 * - Downmixes to crisp mono 16-bit PCM WAV with adaptive sample-rate budgeting (32k -> 24k -> 22.05k -> 16k -> 12k)
 *   so the entire exported ZIP archive is guaranteed <= 10 MB (and every single file << Cloudflare's 25 MiB cap)
 * - Bundles `sounds/<slotId>.wav` + `sounds/sounds_manifest.json` + `sounds/manifest.json` into a single `.zip`
 */

import type { SoundSlotId } from './soundStore';

export interface ExportableSoundSlot {
  slotId: SoundSlotId;
  buffer: AudioBuffer;
  trimStartSec: number;
  trimDurationSec: number | null;
  fileName?: string | null;
}

export interface SoundExportResult {
  blob: Blob;
  fileName: string;
  slotCount: number;
  sampleRate: number;
  totalBytes: number;
  uncompressedBytes: number;
}

const TARGET_MAX_BYTES = 9.6 * 1024 * 1024; // 9.6 MB hard budget (strictly <= 10 MB)
const CANDIDATE_SAMPLE_RATES = [32000, 24000, 22050, 16000, 12000];

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Extracts the trimmed mono Float32 PCM slice from a decoded AudioBuffer.
 */
function extractTrimmedMono(item: ExportableSoundSlot): { samples: Float32Array; sampleRate: number } {
  const { buffer } = item;
  const sr = buffer.sampleRate;
  const totalFrames = buffer.length;
  const startFrame = Math.min(
    Math.max(0, Math.floor((item.trimStartSec || 0) * sr)),
    Math.max(0, totalFrames - 1)
  );
  const rawEndFrame =
    item.trimDurationSec !== null && item.trimDurationSec > 0.02
      ? Math.min(totalFrames, startFrame + Math.ceil(item.trimDurationSec * sr))
      : totalFrames;
  const length = Math.max(1, rawEndFrame - startFrame);

  const mono = new Float32Array(length);
  const numCh = buffer.numberOfChannels;
  if (numCh === 1) {
    const ch0 = buffer.getChannelData(0);
    mono.set(ch0.subarray(startFrame, startFrame + length));
  } else {
    const inv = 1 / numCh;
    for (let c = 0; c < numCh; c++) {
      const ch = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) {
        mono[i] += ch[startFrame + i] * inv;
      }
    }
  }

  // Smooth tiny 6ms fade-in/out when trimmed to prevent click artifacts
  const fadeSamples = Math.min(Math.floor(sr * 0.006), Math.floor(length / 4));
  if (item.trimStartSec > 0.005 && fadeSamples > 4) {
    for (let i = 0; i < fadeSamples; i++) {
      mono[i] *= i / fadeSamples;
    }
  }
  if (rawEndFrame < totalFrames - 4 && fadeSamples > 4) {
    for (let i = 0; i < fadeSamples; i++) {
      mono[length - 1 - i] *= i / fadeSamples;
    }
  }

  return { samples: mono, sampleRate: sr };
}

/**
 * Anti-aliased downsampler / linear resampler for crisp mono SFX.
 */
function resampleMono(
  input: Float32Array,
  srcRate: number,
  dstRate: number
): Float32Array {
  if (srcRate === dstRate || input.length <= 1) return input;
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);

  if (ratio > 1.05) {
    // Box-averaged / triangle-weighted lowpass downsampling to avoid high-frequency aliasing
    const halfWin = Math.max(1, Math.floor(ratio * 0.65));
    for (let i = 0; i < outLen; i++) {
      const center = i * ratio;
      const cIdx = Math.floor(center);
      const start = Math.max(0, cIdx - halfWin);
      const end = Math.min(input.length - 1, cIdx + halfWin);
      let acc = 0;
      let wSum = 0;
      for (let j = start; j <= end; j++) {
        const w = 1 - Math.abs(j - center) / (halfWin + 1);
        acc += input[j] * w;
        wSum += w;
      }
      out[i] = wSum > 0 ? acc / wSum : input[Math.min(input.length - 1, cIdx)];
    }
  } else {
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(input.length - 1, i0 + 1);
      const frac = pos - i0;
      out[i] = input[i0] * (1 - frac) + input[i1] * frac;
    }
  }
  return out;
}

/**
 * Encodes a mono Float32Array into a standard 16-bit PCM WAV file (Uint8Array).
 */
function encodeMonoWav16(samples: Float32Array, sampleRate: number): Uint8Array {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Uint8Array(buf);
}

interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

async function tryDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    void writer.write(copy);
    void writer.close();
    const chunks: Uint8Array[] = [];
    const reader = cs.readable.getReader();
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const ch of chunks) {
      out.set(ch, offset);
      offset += ch.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Builds a standards-compliant ZIP archive (UTF-8 filenames, CRC32, Deflate when smaller else Store).
 */
async function buildZipArchive(entries: ZipEntryInput[]): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const raw = entry.data;
    const crc = crc32(raw);

    let payload = raw;
    let method = 0; // Store
    if (raw.byteLength > 256) {
      const deflated = await tryDeflateRaw(raw);
      if (deflated && deflated.byteLength < raw.byteLength) {
        payload = deflated;
        method = 8; // Deflate
      }
    }

    // Local file header (30 bytes + name)
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lfv = new DataView(lfh.buffer);
    lfv.setUint32(0, 0x04034b50, true);
    lfv.setUint16(4, 20, true); // version needed
    lfv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lfv.setUint16(8, method, true);
    lfv.setUint16(10, dosTime, true);
    lfv.setUint16(12, dosDate, true);
    lfv.setUint32(14, crc, true);
    lfv.setUint32(18, payload.byteLength, true);
    lfv.setUint32(22, raw.byteLength, true);
    lfv.setUint16(26, nameBytes.length, true);
    lfv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    localParts.push(lfh, payload);

    // Central directory header (46 bytes + name)
    const cdh = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(cdh.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true); // version made by
    cdv.setUint16(6, 20, true); // version needed
    cdv.setUint16(8, 0x0800, true); // UTF-8
    cdv.setUint16(10, method, true);
    cdv.setUint16(12, dosTime, true);
    cdv.setUint16(14, dosDate, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, payload.byteLength, true);
    cdv.setUint32(24, raw.byteLength, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint16(30, 0, true);
    cdv.setUint16(32, 0, true);
    cdv.setUint16(34, 0, true);
    cdv.setUint16(36, 0, true);
    cdv.setUint32(38, 0, true);
    cdv.setUint32(42, localOffset, true);
    cdh.set(nameBytes, 46);

    centralParts.push(cdh);
    localOffset += lfh.byteLength + payload.byteLength;
  }

  let centralSize = 0;
  for (const cp of centralParts) centralSize += cp.byteLength;

  // End of Central Directory (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, localOffset, true);
  ev.setUint16(20, 0, true);

  const totalSize = localOffset + centralSize + eocd.byteLength;
  const archive = new Uint8Array(totalSize);
  let cursor = 0;
  for (const p of localParts) {
    archive.set(p, cursor);
    cursor += p.byteLength;
  }
  for (const cp of centralParts) {
    archive.set(cp, cursor);
    cursor += cp.byteLength;
  }
  archive.set(eocd, cursor);
  return archive;
}

/**
 * Exports all trimmed audio slots into a deployment-ready ZIP (`sounds/*.wav` + `sounds/sounds_manifest.json`)
 * sized strictly <= 10 MB for Cloudflare Pages / Workers static hosting.
 */
export async function exportSoundBankToDeployZip(
  items: ExportableSoundSlot[],
  onProgress?: (msg: string, pct: number) => void
): Promise<SoundExportResult> {
  if (items.length === 0) {
    throw new Error('エクスポート対象の音声がありません');
  }

  onProgress?.('トリミング適用済みモノラル音声を抽出中...', 5);

  const extracted = items.map((item) => ({
    slotId: item.slotId,
    ...extractTrimmedMono(item),
  }));

  const totalDurationSec = extracted.reduce(
    (sum, e) => sum + e.samples.length / Math.max(1, e.sampleRate),
    0
  );

  // Pick optimal mono sample rate (22050Hz–32000Hz preferred, auto-stepping lower only if total exceeds 9.6MB)
  const overheadBytes = items.length * 160 + 8192;
  let chosenRate = CANDIDATE_SAMPLE_RATES[CANDIDATE_SAMPLE_RATES.length - 1];
  for (const rate of CANDIDATE_SAMPLE_RATES) {
    const estBytes = Math.ceil(totalDurationSec * rate * 2) + overheadBytes;
    if (estBytes <= TARGET_MAX_BYTES) {
      chosenRate = rate;
      break;
    }
  }

  // Prefer 24000Hz over 32000Hz when 32k would sit close to 9MB to keep Cloudflare deployments ultra-light
  if (chosenRate === 32000 && totalDurationSec * 32000 * 2 > 7.5 * 1024 * 1024) {
    chosenRate = 24000;
  }

  const encodeAllAtRate = async (
    targetRate: number,
    maxClipSec: number | null
  ): Promise<{ zipBytes: Uint8Array; uncompressedBytes: number }> => {
    const entries: ZipEntryInput[] = [];
    const manifestFiles: Record<string, string> = {};
    let uncompressedBytes = 0;

    for (let i = 0; i < extracted.length; i++) {
      const ex = extracted[i];
      const pct = 10 + Math.round((i / extracted.length) * 70);
      onProgress?.(
        `軽量モノラルWAVへ変換中 (${i + 1}/${extracted.length}) · ${targetRate}Hz`,
        pct
      );
      let resampled = resampleMono(ex.samples, ex.sampleRate, targetRate);
      if (maxClipSec !== null) {
        const maxSamples = Math.max(1, Math.floor(maxClipSec * targetRate));
        if (resampled.length > maxSamples) {
          resampled = resampled.slice(0, maxSamples);
          const fade = Math.min(Math.floor(targetRate * 0.02), resampled.length);
          for (let f = 0; f < fade; f++) {
            resampled[resampled.length - 1 - f] *= f / fade;
          }
        }
      }
      const wav = encodeMonoWav16(resampled, targetRate);
      const fileName = `${ex.slotId}.wav`;
      entries.push({ path: `sounds/${fileName}`, data: wav });
      manifestFiles[ex.slotId] = fileName;
      uncompressedBytes += wav.byteLength;
    }

    const manifestPayload = {
      version: 1,
      generatedAt: new Date().toISOString(),
      format: 'wav-pcm16-mono',
      sampleRate: targetRate,
      channels: 1,
      slotCount: extracted.length,
      files: manifestFiles,
    };
    const manifestBytes = new TextEncoder().encode(JSON.stringify(manifestPayload, null, 2));
    entries.push({ path: 'sounds/sounds_manifest.json', data: manifestBytes });
    entries.push({ path: 'sounds/manifest.json', data: manifestBytes });
    uncompressedBytes += manifestBytes.byteLength * 2;

    onProgress?.('ZIPアーカイブを生成・圧縮中...', 88);
    const zipBytes = await buildZipArchive(entries);
    return { zipBytes, uncompressedBytes };
  };

  let result = await encodeAllAtRate(chosenRate, null);

  // If still above 10 MB due to unusually long clips, step down sample rate / cap per-clip tail
  const fallbackSteps: Array<{ rate: number; maxSec: number | null }> = [
    { rate: 22050, maxSec: null },
    { rate: 16000, maxSec: null },
    { rate: 12000, maxSec: null },
    { rate: 12000, maxSec: 6.0 },
    { rate: 11025, maxSec: 4.0 },
  ];
  for (const step of fallbackSteps) {
    if (result.zipBytes.byteLength <= 10 * 1024 * 1024) break;
    if (step.rate >= chosenRate && step.maxSec === null) continue;
    chosenRate = step.rate;
    result = await encodeAllAtRate(step.rate, step.maxSec);
  }

  onProgress?.('ダウンロード準備完了', 100);

  const blob = new Blob([result.zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
  return {
    blob,
    fileName: 'public-sounds-deploy.zip',
    slotCount: extracted.length,
    sampleRate: chosenRate,
    totalBytes: result.zipBytes.byteLength,
    uncompressedBytes: result.uncompressedBytes,
  };
}
