import * as THREE from 'three';
import signFontUrl from '@fontsource/caveat/files/caveat-latin-700-normal.woff2?url';
import { PAPER } from './textures';
import { GENERATORS, type GenArgs, type GenName } from './texgen';

type Source = ImageBitmap | HTMLCanvasElement | OffscreenCanvas;
interface Done {
  /** Shared by every texture over this drawing, so it is on the GPU once however often it is reused. */
  source: THREE.Source;
  repeat: boolean;
  /** ImageBitmaps come flipped from the worker; canvases are flipped by WebGL on upload. */
  flipY: boolean;
}

const sourceOf = (image: Source): THREE.Source => {
  const s = new THREE.Source(image);
  s.needsUpdate = true;
  return s;
};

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
  /** Several, so the drawings are made side by side; empty where workers cannot draw. */
  private workers: { w: Worker; due: number }[] = [];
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
        const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 2));
        for (let i = 0; i < n; i++) {
          const x = { w: new Worker(new URL('./texture.worker.ts', import.meta.url), { type: 'module' }), due: 0 };
          x.w.onmessage = (e: MessageEvent<{ id: number; bitmap?: ImageBitmap; repeat?: boolean; error?: string }>) => {
            const w = this.waiting.get(e.data.id);
            if (!w) return;
            x.due--;
            this.waiting.delete(e.data.id);
            if (e.data.bitmap) {
              this.bitmaps.push(e.data.bitmap);
              w.resolve({ source: sourceOf(e.data.bitmap), repeat: !!e.data.repeat, flipY: false });
            } else w.reject(new Error(e.data.error));
          };
          x.w.postMessage({ type: 'font', family: 'Caveat', weight: '700', url: new URL(signFontUrl, location.href).href });
          this.workers.push(x);
        }
      } catch {
        this.workers.forEach((x) => x.w.terminate());
        this.workers = [];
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
      tex.source = d.source;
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
      // not needsUpdate: that would mark the shared source as changed and send it again
      tex.version++;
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
    if (this.workers.length) {
      const x = this.workers.reduce((a, b) => (b.due < a.due ? b : a));
      x.due++;
      const id = this.nextId++;
      return new Promise<Done>((resolve, reject) => {
        this.waiting.set(id, { resolve, reject });
        x.w.postMessage({ type: 'draw', id, name, args, scale: this.scale });
      }).catch(() => this.drawHere(name, args));
    }
    return this.drawHere(name, args);
  }

  private async drawHere(name: GenName, args: unknown[]): Promise<Done> {
    if ((name === 'sign' || name === 'whiteboard' || name === 'contactBook' || name === 'aboutScreen' || name === 'plaque' || name === 'trophyBanner' || name === 'slide' || name === 'postit') && typeof document !== 'undefined' && 'fonts' in document) {
      await document.fonts.load('700 64px Caveat').catch(() => undefined);
    }
    return new Promise((resolve) => {
      this.queue.push(() => {
        let image: Source;
        let repeat = false;
        try {
          const gen = GENERATORS[name] as (...a: unknown[]) => THREE.CanvasTexture;
          const t = gen(...args);
          image = t.image as Source;
          repeat = t.wrapS === THREE.RepeatWrapping;
        } catch (e) {
          // one drawing that cannot be made must not hold up the rest: plain paper takes its place
          console.warn('drawing', name, e);
          const c = document.createElement('canvas');
          c.width = c.height = 1;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.fillStyle = PAPER;
            ctx.fillRect(0, 0, 1, 1);
          }
          image = c;
        }
        resolve({ source: sourceOf(image), repeat, flipY: true });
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
    this.workers.forEach((x) => x.w.terminate());
    this.queue = [];
    this.bitmaps.forEach((b) => b.close());
  }
}
