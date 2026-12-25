/* A photo from the camera or the library, made small enough for one Firestore document (firestore.rules: 900,000
   characters) and still sharp enough to read the small print of a two-page spread. */
const LONG_EDGE_PX = 2400;
export const PHOTO_MAX_CHARACTERS = 850_000;

/** the photo as a JPEG data URL; rejects when the file is no image this browser can open */
export async function shrinkPhoto(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const longEdge = Math.max(image.naturalWidth, image.naturalHeight);
    // detail that will not fit costs quality first, then size
    for (const [edge, quality] of [
      [LONG_EDGE_PX, 0.65],
      [LONG_EDGE_PX, 0.5],
      [1800, 0.55],
      [1400, 0.55],
      [1000, 0.5],
    ]) {
      const scale = Math.min(1, edge / longEdge);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No 2D canvas');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL('image/jpeg', quality);
      // iOS keeps a canvas's memory until it is garbage collected, unless it is emptied
      canvas.width = canvas.height = 0;
      if (photo.length <= PHOTO_MAX_CHARACTERS) return photo;
    }
    throw new Error('The photo stays too big');
  } finally {
    URL.revokeObjectURL(url);
  }
}
