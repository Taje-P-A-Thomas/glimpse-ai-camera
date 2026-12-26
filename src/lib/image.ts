import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type Prepared = { base64: string; mediaType: 'image/jpeg'; thumb: string };

/**
 * Shrinks a photo before sending it: long edge 1280px is plenty for reading text
 * and keeps uploads small. Also makes a small thumbnail for the history list.
 */
export async function prepare(uri: string, width?: number, longEdge = 1280, quality = 0.75): Promise<Prepared> {
  const scale = (w: number) => (width && width < w ? width : w);
  const big = await (
    await ImageManipulator.manipulate(uri)
      .resize({ width: scale(longEdge) })
      .renderAsync()
  ).saveAsync({ base64: true, compress: quality, format: SaveFormat.JPEG });
  const small = await (
    await ImageManipulator.manipulate(uri)
      .resize({ width: scale(420) })
      .renderAsync()
  ).saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
  if (!big.base64 || !small.base64) throw new Error('Could not read the photo.');
  return { base64: big.base64, mediaType: 'image/jpeg', thumb: `data:image/jpeg;base64,${small.base64}` };
}
