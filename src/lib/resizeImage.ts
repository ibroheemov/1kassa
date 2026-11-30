// Product photos are stored in the database, so they are shrunk in the browser before they are saved:
// a 4 MB phone photo becomes ~80-150 KB, which is plenty for cards and the zoom view.

const MAX_SIDE = 1280;
const QUALITY = 0.82;
const KEEP_AS_IS_BYTES = 150 * 1024;

function readAsDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Resizes (longest side 1280px) and re-encodes as JPEG. Falls back to the original file if the browser can't decode it. */
export async function imageFileToDataUrl(file: File): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    if (file.size <= KEEP_AS_IS_BYTES && longest <= MAX_SIDE) {
      bitmap.close();
      return await readAsDataUrl(file);
    }
    const scale = Math.min(1, MAX_SIDE / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return await readAsDataUrl(file);
    }
    // JPEG has no transparency: paint white first so transparent PNGs don't turn black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const resized = canvas.toDataURL("image/jpeg", QUALITY);
    // Never make a small file bigger.
    return resized.length < file.size * 1.37 ? resized : await readAsDataUrl(file);
  } catch {
    return readAsDataUrl(file);
  }
}
