import {
  BoxGeometry,
  ConeGeometry,
  DataTexture,
  NearestFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import type { BufferGeometry } from 'three';
import { COLORS } from '../look';
import type { Witness } from '../model';
import { PART_ORDER, WITNESS_PARTS } from '../witness-parts';

export interface OverlayGeometries {
  /** One box per witness, sized from WITNESS_PARTS. */
  proxies: Record<Witness, BufferGeometry>;
  /** Unit box for the focus outline; scaled per part. */
  outlineBox: BufferGeometry;
  /** Downward pyramid for the selected marker. */
  marker: BufferGeometry;
}

export function buildOverlayGeometries(): OverlayGeometries {
  const proxies = {} as Record<Witness, BufferGeometry>;
  for (const w of PART_ORDER) {
    const { size } = WITNESS_PARTS[w].hitBox;
    proxies[w] = new BoxGeometry(size[0], size[1], size[2]);
  }
  const marker = new ConeGeometry(0.16, 0.34, 4, 1);
  marker.rotateX(Math.PI);
  return { proxies, outlineBox: new BoxGeometry(1, 1, 1), marker };
}

/** 8x1 stripe: four light then four dark texels, nearest filtering, no mipmaps (8.4). */
export function buildBeltTexture(): DataTexture {
  const light = hexBytes(COLORS.beltLight);
  const dark = hexBytes(COLORS.beltDark);
  const data = new Uint8Array(8 * 4);
  for (let i = 0; i < 8; i += 1) {
    const c = i < 4 ? light : dark;
    data.set([c[0], c[1], c[2], 255], i * 4);
  }
  const tex = new DataTexture(data, 8, 1, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  // 6 m of belt at a 0.5 m pitch.
  tex.repeat.set(12, 1);
  tex.needsUpdate = true;
  return tex;
}

function hexBytes(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}
