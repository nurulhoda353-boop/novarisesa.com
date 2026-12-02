/**
 * Makes photos and videos small *in the worker's phone* before they are uploaded, so the database stays light
 * and the upload costs little mobile data. A complaint photo only has to be readable, not beautiful:
 *   photos  -> longest side 1280 px, JPEG quality 0.7      (about 100-250 KB)
 *   videos  -> 640 px wide, ~450 kbps video + 40 kbps audio (about 3.5 MB per minute), WebM or MP4
 * If a browser cannot do it, the original is kept only when it is small enough to be accepted.
 */

export const MAX_VIDEO_SECONDS = 120;
const IMAGE_MAX_SIDE = 1280;
const IMAGE_QUALITY = 0.7;
const VIDEO_WIDTH = 640;
const VIDEO_BITRATE = 450_000;
const AUDIO_BITRATE = 40_000;
const UNCOMPRESSED_VIDEO_LIMIT = 8 * 1024 * 1024;

export interface Prepared {
  file: File;
  originalSize: number;
}

export class CompressError extends Error {}

function renamed(file: File, blob: Blob, extension: string): File {
  const base = file.name.replace(/\.[^.]+$/, "") || "file";
  return new File([blob], `${base}.${extension}`, { type: blob.type, lastModified: Date.now() });
}

export async function compressImage(file: File): Promise<File> {
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file; // e.g. a format this browser cannot decode: the size check later decides
  }
  const { width, height } = bitmap;
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.fillStyle = "#ffffff"; // PNG screenshots with transparency would otherwise turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", IMAGE_QUALITY));
  if (!blob || (scale === 1 && blob.size >= file.size)) return file;
  return renamed(file, blob, "jpg");
}

function pickVideoType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export function canCompressVideo(): boolean {
  return pickVideoType() !== null && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
}

/** Re-records the clip at low resolution and bitrate. Takes about as long as the clip itself. */
export async function compressVideo(file: File, onProgress?: (fraction: number) => void): Promise<File> {
  const mimeType = pickVideoType();
  if (!mimeType || !canCompressVideo()) throw new CompressError("unsupported");

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.preload = "auto";
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new CompressError("unreadable"));
    });
    // Clips recorded in a browser (WebM) have no duration in the header: seeking far ahead makes the
    // browser work it out.
    if (!Number.isFinite(video.duration)) {
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        video.currentTime = 1e101;
      });
      video.currentTime = 0;
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });
    }
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration > MAX_VIDEO_SECONDS) throw new CompressError("too_long");

    const scale = Math.min(1, VIDEO_WIDTH / video.videoWidth);
    const width = Math.max(2, Math.round((video.videoWidth * scale) / 2) * 2);
    const height = Math.max(2, Math.round((video.videoHeight * scale) / 2) * 2);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new CompressError("unsupported");

    const stream = canvas.captureStream(20);
    // Keep the sound (it can be the evidence), routed into the recording only - nothing plays out loud.
    let audioContext: AudioContext | null = null;
    try {
      audioContext = new AudioContext();
      const source = audioContext.createMediaElementSource(video);
      const destination = audioContext.createMediaStreamDestination();
      source.connect(destination);
      destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      await audioContext.resume();
    } catch {
      audioContext = null; // picture only
    }

    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BITRATE, audioBitsPerSecond: AUDIO_BITRATE });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => event.data.size > 0 && chunks.push(event.data);
    const finished = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new CompressError("failed"));
    });

    let drawing = true;
    const draw = () => {
      if (!drawing) return;
      ctx.drawImage(video, 0, 0, width, height);
      onProgress?.(Math.min(1, video.currentTime / duration));
      requestAnimationFrame(draw);
    };
    recorder.start(1000);
    await video.play();
    draw();
    await new Promise<void>((resolve, reject) => {
      const guard = window.setTimeout(() => reject(new CompressError("timeout")), (duration + 15) * 1000 * 1.5);
      video.onended = () => {
        window.clearTimeout(guard);
        resolve();
      };
    });
    drawing = false;
    recorder.stop();
    await finished;
    stream.getTracks().forEach((track) => track.stop());
    void audioContext?.close();

    const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
    onProgress?.(1);
    if (blob.size >= file.size) return file;
    return renamed(file, blob, blob.type === "video/mp4" ? "mp4" : "webm");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Compresses whatever was picked. Photos are always shrunk; videos are re-encoded when the browser can.
 * Throws CompressError("too_big") for something that cannot be made small enough to send.
 */
export async function prepareFile(
  file: File,
  maxBytes: number,
  onProgress?: (fraction: number) => void,
): Promise<Prepared> {
  const originalSize = file.size;
  let result = file;
  if (file.type.startsWith("image/")) {
    result = await compressImage(file);
  } else if (file.type.startsWith("video/")) {
    try {
      result = await compressVideo(file, onProgress);
    } catch (error) {
      if (!(error instanceof CompressError)) throw error;
      console.warn("Video compression skipped:", error);
      // Unsupported browser or an odd file: the original goes through only if it is already small.
      if (file.size > UNCOMPRESSED_VIDEO_LIMIT) throw new CompressError("too_big");
      result = file;
    }
  }
  if (result.size > maxBytes) throw new CompressError("too_big");
  return { file: result, originalSize };
}
