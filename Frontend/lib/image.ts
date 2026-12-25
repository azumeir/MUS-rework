const MAX_EDGE_PX = 1280;
const MAX_ENCODED_LENGTH = 900_000;

export async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const dataUrl = canvas.toDataURL('image/webp', 0.82);
  if (dataUrl.length > MAX_ENCODED_LENGTH) throw new Error('This picture is too detailed to attach.');
  return dataUrl;
}
