const EBML = [0x1a, 0x45, 0xdf, 0xa3] as const;

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/** Basic container signature check; MIME headers supplied by browsers are not trusted. */
export function isSupportedDubbingMedia(mimeType: string, bytes: Uint8Array): boolean {
  if (mimeType === "video/mp4" || mimeType === "video/quicktime" || mimeType === "audio/mp4" || mimeType === "audio/x-m4a") {
    return bytes.length >= 12 && startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4);
  }
  if (mimeType === "video/webm" || mimeType === "video/x-matroska") {
    return bytes.length >= 4 && startsWith(bytes, EBML);
  }
  if (mimeType === "audio/wav") {
    return bytes.length >= 12 &&
      startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
      startsWith(bytes, [0x57, 0x41, 0x56, 0x45], 8);
  }
  if (mimeType === "audio/mpeg") {
    return startsWith(bytes, [0x49, 0x44, 0x33]) ||
      (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  }
  return false;
}
