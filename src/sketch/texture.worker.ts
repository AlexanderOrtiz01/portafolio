/// <reference lib="webworker" />
import { RepeatWrapping } from 'three';
import { GENERATORS, type GenName } from './texgen';

/** Draws the pencil textures off the main thread and sends them back as ImageBitmaps. */

interface FontMsg {
  type: 'font';
  family: string;
  weight: string;
  url: string;
}
interface DrawMsg {
  type: 'draw';
  id: number;
  name: GenName;
  args: unknown[];
  /** 1 for full size; below 1 the bitmap is scaled down before it is sent. */
  scale: number;
}

declare const self: DedicatedWorkerGlobalScope;

let fontReady: Promise<void> = Promise.resolve();

self.onmessage = async (e: MessageEvent<FontMsg | DrawMsg>) => {
  const m = e.data;
  if (m.type === 'font') {
    fontReady = (async () => {
      try {
        const face = new FontFace(m.family, `url(${m.url})`, { weight: m.weight });
        await face.load();
        (self as unknown as { fonts: FontFaceSet }).fonts.add(face);
      } catch {
        /* the signs fall back to a cursive font */
      }
    })();
    return;
  }
  try {
    if (m.name === 'sign' || m.name === 'whiteboard' || m.name === 'contactBook' || m.name === 'aboutScreen' || m.name === 'plaque' || m.name === 'trophyBanner' || m.name === 'slide' || m.name === 'postit') await fontReady;
    const gen = GENERATORS[m.name] as (...a: unknown[]) => { image: OffscreenCanvas; wrapS: number };
    const tex = gen(...m.args);
    const canvas = tex.image;
    const k = m.scale > 0 && m.scale < 1 ? m.scale : 1;
    const bitmap = await createImageBitmap(canvas, {
      ...(k < 1
        ? { resizeWidth: Math.max(1, Math.round(canvas.width * k)), resizeHeight: Math.max(1, Math.round(canvas.height * k)), resizeQuality: 'medium' as const }
        : {}),
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    self.postMessage({ id: m.id, bitmap, repeat: tex.wrapS === RepeatWrapping }, [bitmap]);
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err) });
  }
};
