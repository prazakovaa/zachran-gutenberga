/** Zmenší a překóduje fotku ještě v prohlížeči – z foťáku chodí snímky
    přes 5 MB, což by se na mobilních datech ve škole načítalo věčnost
    a zbytečně by to plnilo úložiště. */
export async function downscaleImage(file: File | Blob, maxWidth: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Nepodařilo se zpracovat obrázek.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Převod se nezdařil."))),
      "image/webp",
      0.82
    );
  });
}
