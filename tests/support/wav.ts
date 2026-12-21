/** 16kHz・モノラル・16bit PCM の WAV を [-1,1] の音にする。 */
export function decodeWav(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    if (id === 'fmt ') {
      const format = [view.getUint16(offset + 10, true), view.getUint32(offset + 12, true)];
      if (format.join() !== '1,16000') throw new Error(`16kHz・モノラルではない（${format.join()}）`);
    } else if (id === 'data') {
      return Float32Array.from(
        { length: size / 2 },
        (_, i) => view.getInt16(offset + 8 + i * 2, true) / 32768,
      );
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error('WAV の data がない');
}
