import { describe, expect, it } from "vitest";
import { isSupportedDubbingMedia } from "@/lib/security/media";

describe("isSupportedDubbingMedia", () => {
  it("accepts valid MP4, WebM, WAV and MP3 signatures", () => {
    expect(isSupportedDubbingMedia("video/mp4", new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]))).toBe(true);
    expect(isSupportedDubbingMedia("video/webm", new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe(true);
    expect(isSupportedDubbingMedia("audio/wav", new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))).toBe(true);
    expect(isSupportedDubbingMedia("audio/mpeg", new Uint8Array([0x49, 0x44, 0x33, 0, 0]))).toBe(true);
  });

  it("rejects MIME spoofing, short headers and unsupported types", () => {
    expect(isSupportedDubbingMedia("video/mp4", new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe(false);
    expect(isSupportedDubbingMedia("audio/wav", new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBe(false);
    expect(isSupportedDubbingMedia("application/octet-stream", new Uint8Array([1, 2, 3]))).toBe(false);
  });
});
