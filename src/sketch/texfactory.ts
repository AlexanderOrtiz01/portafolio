import * as THREE from 'three';
import signFontUrl from '@fontsource/caveat/files/caveat-latin-700-normal.woff2?url';
import { GENERATORS, type GenArgs, type GenName } from './texgen';

type Source = ImageBitmap | HTMLCanvasElement | OffscreenCanvas;
interface Done {
  image: Source;
  repeat: boolean;
  /** ImageBitmaps come flipped from the worker; canvases are flipped by WebGL on upload. */
  flipY: boolean;
}

const workerSupported = () =>
  typeof Worker !== 'undefined' &&
  typeof OffscreenCanvas !== 'undefined' &&
  typeof createImageBitmap !== 'undefined' &&
  (() => {
    try {
      return !!new OffscreenCanvas(1, 1).getContext('2d');
    } catch {
      return false;
    }
  })();

/**
 * Hands out textures at once and fills them in when drawn. Drawing happens in a worker where the
 * browser allows it, otherwise on the page one texture per task so no single task runs long.
 * Asking twice for the same texture draws it once; each caller gets its own THREE.Texture (own
 * repeat and offset) over the shared image.
 */
export class TextureFactory {
  private readonly worker: Worker | null = null;
  private readonly done = new Map<string, Promise<Done>>();
  private readonly waiting = new Map<number, { resolve: (d: Done) => void; reject: (e: unknown) => void }>();
  private readonly bitmaps: ImageBitmap[] = [];
  private nextId = 1;
  private anisotropy = 4;
  /** Below 1, drawings are sent smaller (software renderers and low-end devices). */
  private scale = 1;
  private disposed = false;
  /** Main-thread fallback queue. */
  private queue: (() => void)[] = [];
  private pumping = false;

  constructor(private readonly onReady: (tex: THREE.Texture) => void) {
    if (workerSupported()) {
      try {
        this.worker = new Worker(new URL('./texture.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<{ id: number; bitmap?: ImageBitmap; repeat?: boolean; error?: string }>) => {
          const w = this.waiting.get(e.data.id);
          if (!w) return;
          this.waiting.delete(e.data.id);
          if (e.data.bitmap) {
            this.bitmaps.push(e.data.bitmap);
            w.resolve({ image: e.data.bitmap, repeat: !!e.data.repeat, flipY: false });
          } else w.reject(new Error(e.data.error));
        };
        this.worker.postMessage({ type: 'font', family: 'Caveat', weight: '700', url: new URL(signFontUrl, location.href).href });
      } catch {
        this.worker = null;
      }
    }
  }

  setScale(k: number): void {
    this.scale = k;
  }

  setAnisotropy(n: number): void {
    this.anisotropy = Math.max(1, Math.min(8, n));
  }

  /** A texture that is empty until drawn; `whenReady` tells when. */
  get<N extends GenName>(name: N, ...args: GenArgs<N>): THREE.Texture {
    const key = name + JSON.stringify(args);
    let p = this.done.get(key);
    if (!p) {
      p = this.draw(name, args);
      this.done.set(key, p);
    }
    const tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.gen = [name, args];
    tex.userData.ready = p.then((d) => {
      if (this.disposed) return;
      tex.image = d.image;
      tex.flipY = d.flipY;
      tex.anisotropy = this.anisotropy;
      if (d.repeat) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
      }
      if (this.scale < 1) {
        // low-power path: no mipmaps, they are the slowest part of a software upload
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
      }
      tex.needsUpdate = true;
      this.onReady(tex);
    });
    return tex;
  }

  /** Another texture over the same drawing as `tex` (from get), with its own repeat and offset. */
  copy(tex: THREE.Texture): THREE.Texture {
    const [name, args] = tex.userData.gen as [GenName, unknown[]];
    return (this.get as (n: GenName, ...a: unknown[]) => THREE.Texture)(name, ...args);
  }

  /** Resolves once `tex` (from get) has its image. */
  whenReady(tex: THREE.Texture): Promise<void> {
    return (tex.userData.ready as Promise<void> | undefined) ?? Promise.resolve();
  }

  private draw(name: GenName, args: unknown[]): Promise<Done> {
    if (this.worker) {
      const id = this.nextId++;
      return new Promise<Done>((resolve, reject) => {
        this.waiting.set(id, { resolve, reject });
        this.worker!.postMessage({ type: 'draw', id, name, args, scale: this.scale });
      }).catch(() => this.drawHere(name, args));
    }
    return this.drawHere(name, args);
  }

  private async drawHere(name: GenName, args: unknown[]): Promise<Done> {
    if (name === 'sign' && typeof document !== 'undefined' && 'fonts' in document) {
      await document.fonts.load('700 64px Caveat').catch(() => undefined);
    }
    return new Promise((resolve) => {
      this.queue.push(() => {
        const gen = GENERATORS[name] as (...a: unknown[]) => THREE.CanvasTexture;
        const t = gen(...args);
        resolve({ image: t.image as Source, repeat: t.wrapS === THREE.RepeatWrapping, flipY: true });
      });
      this.pump();
    });
  }

  /** One texture per macrotask, so the page stays responsive. */
  private pump(): void {
    if (this.pumping) return;
    this.pumping = true;
    const step = () => {
      if (this.disposed) return;
      const job = this.queue.shift();
      if (!job) {
        this.pumping = false;
        return;
      }
      job();
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  }

  dispose(): void {
    this.disposed = true;
    this.worker?.terminate();
    this.queue = [];
    this.bitmaps.forEach((b) => b.close());
  }
}
