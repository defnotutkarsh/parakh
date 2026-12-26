import type { CompiledJD, LanguageMode } from "@/lib/types";

const CACHE_SCHEMA_VERSION = "v2";

function fnv1aFallbackHex(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[bytes.length - 1 - i];
    h2 = Math.imul(h2, 0x01000193);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0") +
    bytes.length.toString(16).padStart(8, "0")
  );
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return fnv1aFallbackHex(new Uint8Array(buffer));
}

export async function sha256Text(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  return sha256Hex(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

export async function computeResumeCacheKey(
  fileBuffer: ArrayBuffer,
  compiledJd: CompiledJD,
  language: LanguageMode,
): Promise<{ fileHash: string; cacheKey: string }> {
  const fileHash = (await sha256Hex(fileBuffer)).slice(0, 20);
  const jdPayload = JSON.stringify({
    roleTitle: compiledJd.roleTitle,
    criteria: compiledJd.criteria.map((c) => ({
      id: c.id,
      label: c.label,
      required: c.required,
    })),
    language,
    v: CACHE_SCHEMA_VERSION,
  });
  const jdSig = (await sha256Text(jdPayload)).slice(0, 12);
  return { fileHash, cacheKey: `${fileHash}:${jdSig}` };
}
