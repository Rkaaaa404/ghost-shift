const GLB_MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK = 0x4e4f534a; // "JSON"
const HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;

/** Returns the parsed JSON chunk of a glb, without any loader. Throws when the file is not a glb. */
export function readGlbJson(data: ArrayBuffer): Record<string, unknown> {
  if (data.byteLength < HEADER_BYTES + CHUNK_HEADER_BYTES) {
    throw new Error('not a glb: file is too short');
  }
  const view = new DataView(data);
  if (view.getUint32(0, true) !== GLB_MAGIC) {
    throw new Error('not a glb: bad magic');
  }
  if (view.getUint32(HEADER_BYTES + 4, true) !== JSON_CHUNK) {
    throw new Error('not a glb: first chunk is not JSON');
  }
  const length = view.getUint32(HEADER_BYTES, true);
  const start = HEADER_BYTES + CHUNK_HEADER_BYTES;
  const text = new TextDecoder().decode(new Uint8Array(data, start, length));
  return JSON.parse(text) as Record<string, unknown>;
}
