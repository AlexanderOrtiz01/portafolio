import '@fontsource/caveat/700.css';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import {
  CONTENT,
  EMAIL,
  LINKEDIN,
  LINKEDIN_LABEL,
  PLATFORMS,
  detectLang,
  type CaseText,
  type Content,
  type Item,
  type Lang,
} from './i18n';
import type { Corridor, DoorDef, RoomId } from './sketch/Corridor';

/* ------------------------------------------------------------------ */
/* Static data                                                         */
/* ------------------------------------------------------------------ */

const ROOM_ORDER: RoomId[] = ['about', 'projects', 'skills', 'education', 'contact'];

const DOOR_LABELS: Record<Lang, Record<RoomId, string>> = {
  es: { about: 'Sobre mí', projects: 'Proyectos', skills: 'Habilidades', education: 'Formación', contact: 'Contacto' },
  en: { about: 'About', projects: 'Projects', skills: 'Skills', education: 'Education', contact: 'Contact' },
};

const UI_TEXT: Record<Lang, {
  hint: string;
  office: string;
  doors: string;
  close: string;
  back: string;
  loading: string;
  flatTitle: string;
  flatNote: string;
  openCase: string;
  progress: string;
  menu: string;
}> = {
  es: {
    hint: 'Desplázate para caminar por el pasillo · haz clic en una puerta',
    office: 'Haz clic, desplázate hacia atrás o pulsa Esc para volver al pasillo',
    doors: 'Puertas',
    close: 'Salir de la sala',
    back: 'Volver a la galería',
    loading: 'Afilando el lápiz…',
    flatTitle: 'Elige una puerta',
    flatNote: 'Tu navegador no puede mostrar el pasillo 3D, pero todas las salas siguen aquí.',
    openCase: 'Ver detalle',
    progress: 'Recorrido del pasillo',
    menu: 'Menú de puertas',
  },
  en: {
    hint: 'Scroll to walk down the hallway · click a door',
    office: 'Click, scroll back or press Esc to return to the hallway',
    doors: 'Doors',
    close: 'Leave the room',
    back: 'Back to the gallery',
    loading: 'Sharpening the pencil…',
    flatTitle: 'Pick a door',
    flatNote: "Your browser can't show the 3D hallway, but every room is still here.",
    openCase: 'See details',
    progress: 'Hallway progress',
    menu: 'Door menu',
  },
};

const LOGO_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob('./assets/logos/*.{png,svg}', { eager: true, query: '?url', import: 'default' }) as Record<
      string,
      string
    >,
  ).map(([path, url]) => [path.split('/').pop()!.replace(/\.(png|svg)$/, ''), url]),
);

const asList = (logo?: string | string[]) => (logo ? (Array.isArray(logo) ? logo : [logo]) : []);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The projects proper: the gallery's last card, about QA, has no logo and is not one. */
function projectNames(lang: Lang): string[] {
  return CONTENT[lang].cases.filter((k) => k.logo).map((k) => k.name);
}

/** The short version of the profile, drawn on the laptop until the page itself covers its display. */
function aboutScreen(lang: Lang) {
  const { profile, ui } = CONTENT[lang];
  return { name: 'Edwin Villalta', role: ui.role, lines: profile.facts.map(([, v]) => v) };
}

function doorDefs(lang: Lang): DoorDef[] {
  return ROOM_ORDER.map((id) => ({ id, label: DOOR_LABELS[lang][id] }));
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function Logo({ name, alt = '' }: { name: string; alt?: string }) {
  const url = LOGO_URLS[name];
  if (!url) return null;
  return <img className="sk-logo" src={url} alt={alt} loading="lazy" decoding="async" />;
}

function ItemList({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <ul className="sk-items">
      {items.map((it, i) => (
        <li key={i}>
          {it.logo && <Logo name={it.logo} />}
          <div>
            {(it.head || it.meta) && (
              <p className="sk-item-head">
                {it.head && <strong>{it.head}</strong>}
                {it.meta && <span className="sk-meta">{it.meta}</span>}
              </p>
            )}
            <p>{it.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Stack({ stack }: { stack: string[] }) {
  if (!stack.length) return null;
  return (
    <ul className="sk-chips" aria-label="Stack">
      {stack.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}

function RoomHeading({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <header className="sk-room-head">
      <p className="sk-kicker">{kicker}</p>
      <h2 id="sk-room-title" className="sk-hand">
        {title}
      </h2>
      {sub && <p className="sk-sub">{sub}</p>}
      <svg className="sk-underline" viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true">
        <path d="M2 8 C 60 2, 120 11, 180 6 S 270 3, 298 7" />
        <path d="M6 10 C 70 6, 140 12, 210 8 S 280 7, 296 9" />
      </svg>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Rooms                                                               */
/* ------------------------------------------------------------------ */

function AboutRoom({ c }: { c: Content }) {
  const p = c.profile;
  return (
    <>
      <RoomHeading kicker={p.kicker} title={p.title} sub={p.sub} />
      <div className="sk-about">
        <div className="sk-about-text">
          <p className="sk-body">{p.body}</p>
          <ItemList items={p.items} />
          <p className="sk-kicker sk-gap">{p.platforms}</p>
          <ul className="sk-platforms">
            {PLATFORMS.map(([logo, name]) => (
              <li key={logo} title={name}>
                {LOGO_URLS[logo] ? <Logo name={logo} alt={name} /> : <span>{name}</span>}
              </li>
            ))}
          </ul>
        </div>
        <dl className="sk-facts">
          {p.facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div>
            <dt>{p.when}</dt>
            <dd>{c.ui.role}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}

function CaseCard({ k, index, onOpen, label }: { k: CaseText; index: number; onOpen: () => void; label: string }) {
  const tilt = [-2.2, 1.6, -1.1, 2.4, -1.8, 1.2][index % 6];
  return (
    <li className="sk-card" style={{ ['--tilt' as string]: `${tilt}deg` }}>
      <button type="button" className="sk-card-btn" onClick={onOpen} aria-label={`${k.name} · ${label}`}>
        <span className="sk-pin" aria-hidden="true" />
        <span className="sk-card-logos">
          {asList(k.logo).map((l) => (
            <Logo key={l} name={l} />
          ))}
        </span>
        <span className="sk-card-kind">{k.kind}</span>
        <span className="sk-card-name sk-hand">{k.name}</span>
        <span className="sk-card-sub">{k.sub}</span>
        <span className="sk-card-when">{k.when}</span>
      </button>
    </li>
  );
}

function CaseDetail({ k, onBack, backLabel }: { k: CaseText; onBack: () => void; backLabel: string }) {
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => backRef.current?.focus(), []);
  return (
    <article className="sk-note" aria-labelledby="sk-case-title">
      <button ref={backRef} type="button" className="sk-link-btn" onClick={onBack}>
        ← {backLabel}
      </button>
      <div className="sk-note-head">
        <div>
          <p className="sk-kicker">
            {k.kicker} · {k.when}
          </p>
          <h3 id="sk-case-title" className="sk-hand">
            {k.title}
          </h3>
          <p className="sk-sub">{k.sub}</p>
        </div>
        <div className="sk-note-logos">
          {asList(k.logo).map((l) => (
            <Logo key={l} name={l} alt={l} />
          ))}
        </div>
      </div>
      <p className="sk-body">{k.body}</p>
      <ItemList items={k.items} />
      <Stack stack={k.stack} />
      <p className="sk-fig">— {k.fig}</p>
    </article>
  );
}

function ProjectsRoom({ c, lang }: { c: Content; lang: Lang }) {
  const [open, setOpen] = useState<number | null>(null);
  const lastCard = useRef<number | null>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const t = UI_TEXT[lang];

  useEffect(() => {
    if (open === null && lastCard.current !== null) {
      const btns = gridRef.current?.querySelectorAll<HTMLButtonElement>('.sk-card-btn');
      btns?.[lastCard.current]?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setOpen(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  return (
    <>
      <RoomHeading kicker={lang === 'es' ? 'LA GALERÍA' : 'THE GALLERY'} title={DOOR_LABELS[lang].projects} />
      {open === null ? (
        <ul className="sk-gallery" ref={gridRef}>
          {c.cases.map((k, i) => (
            <CaseCard
              key={k.name}
              k={k}
              index={i}
              label={t.openCase}
              onOpen={() => {
                lastCard.current = i;
                setOpen(i);
              }}
            />
          ))}
        </ul>
      ) : (
        <CaseDetail k={c.cases[open]} onBack={() => setOpen(null)} backLabel={t.back} />
      )}
    </>
  );
}

function SkillsRoom({ c }: { c: Content }) {
  const s = c.skills;
  return (
    <>
      <RoomHeading kicker={s.kicker} title={s.title} />
      <ul className="sk-groups">
        {s.groups.map((g) => (
          <li key={g.head}>
            <h3 className="sk-hand">{g.head}</h3>
            <p>{g.text}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

function EducationRoom({ c }: { c: Content }) {
  const e = c.education;
  return (
    <>
      <RoomHeading kicker={e.kicker} title={e.title} />
      <ItemList items={e.studies} />
      <div className="sk-two">
        <section>
          <p className="sk-kicker sk-gap">{e.certsLabel}</p>
          <ItemList items={e.certs} />
        </section>
        <section>
          <p className="sk-kicker sk-gap">{e.langsLabel}</p>
          <ItemList items={e.langs} />
        </section>
      </div>
    </>
  );
}

function ContactRoom({ c }: { c: Content }) {
  const k = c.contact;
  return (
    <>
      <RoomHeading kicker={k.kicker} title={k.title} sub={k.body} />
      <dl className="sk-contact">
        <div>
          <dt>{k.emailLabel}</dt>
          <dd>
            <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </dd>
        </div>
        <div>
          <dt>{k.linkedinLabel}</dt>
          <dd>
            <a href={LINKEDIN} target="_blank" rel="noopener noreferrer">
              {LINKEDIN_LABEL}
            </a>
          </dd>
        </div>
        <div>
          <dt>{k.locationLabel}</dt>
          <dd>{k.location}</dd>
        </div>
      </dl>
      <p className="sk-thanks sk-hand">
        {c.back.thanks.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </p>
      <p className="sk-kicker">{c.back.sign}</p>
    </>
  );
}

function RoomBody({ id, c, lang }: { id: RoomId; c: Content; lang: Lang }): ReactNode {
  switch (id) {
    case 'about':
      return <AboutRoom c={c} />;
    case 'projects':
      return <ProjectsRoom c={c} lang={lang} />;
    case 'skills':
      return <SkillsRoom c={c} />;
    case 'education':
      return <EducationRoom c={c} />;
    case 'contact':
      return <ContactRoom c={c} />;
  }
}

function Room({
  id,
  c,
  lang,
  closing,
  onClose,
}: {
  id: RoomId;
  c: Content;
  lang: Lang;
  closing: boolean;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    panelRef.current?.scrollTo({ top: 0 });
  }, [id]);

  // Keep Tab inside the open room.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab' || !panelRef.current) return;
    const nodes = panelRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="sk-room"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sk-room-title"
      data-closing={closing || undefined}
      onKeyDown={onKeyDown}
    >
      <div className="sk-page" ref={panelRef} data-room={id}>
        <button ref={closeRef} type="button" className="sk-close" onClick={onClose} aria-label={UI_TEXT[lang].close}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5 L19 19 M19 5 L5 19" />
          </svg>
        </button>
        <span className="sk-room-tag sk-hand" aria-hidden="true">
          {DOOR_LABELS[lang][id]}
        </span>
        <RoomBody id={id} c={c} lang={lang} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

export default function SketchApp() {
  const [lang, setLang] = useState<Lang>(detectLang);
  const [mode, setMode] = useState<'loading' | '3d' | 'flat'>('loading');
  /** The 3D is drawn and warmed up: it takes the place of the static poster. */
  const [ready, setReady] = useState(false);
  /** Starts the 3D (once); resolves with the corridor, or null when only the flat doors work. */
  const start3d = useRef<() => Promise<Corridor | null>>(() => Promise.resolve(null));
  const [room, setRoom] = useState<RoomId | null>(null);
  const [hover, setHover] = useState<RoomId | null>(null);
  const [inOffice, setInOffice] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  /** The page is sliding out; it unmounts when the animation ends. */
  const [closing, setClosing] = useState(false);
  /** The camera is on its way to a door: the hint hides and the nav dims. */
  const [walking, setWalking] = useState(false);

  const hostRef = useRef<HTMLDivElement>(null);
  /** Hallway progress, 0..1. It changes every frame, so it goes straight to the DOM, not through state. */
  const progressValue = useRef(0);
  const progressEl = useRef<HTMLDivElement | null>(null);
  const corridorRef = useRef<Corridor | null>(null);
  const langRef = useRef(lang);
  const returnFocus = useRef<HTMLElement | null>(null);
  /** Safety net in case the corridor never reports the arrival. */
  const pendingOpen = useRef<number | null>(null);
  /** Delay between arriving on the balcony and the page coming in. */
  const mountTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const walkTimer = useRef<number | null>(null);
  /** The room that is open or about to open, to ignore a second arrival for it. */
  const roomRef = useRef<RoomId | null>(null);
  const hoverRef = useRef<RoomId | null>(null);

  const c = CONTENT[lang];
  const t = UI_TEXT[lang];

  const clear = (ref: { current: number | null }) => {
    if (ref.current !== null) {
      clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const paintProgress = useCallback(() => {
    const el = progressEl.current;
    if (!el) return;
    const p = Math.max(0, Math.min(1, progressValue.current));
    const now = String(Math.round(p * 100));
    if (el.getAttribute('aria-valuenow') !== now) el.setAttribute('aria-valuenow', now);
    (el.firstElementChild as HTMLElement).style.transform = `scaleX(${p})`;
  }, []);

  /** The bar unmounts while a room is open: paint the last value when it comes back. */
  const mountProgress = useCallback(
    (el: HTMLDivElement | null) => {
      progressEl.current = el;
      paintProgress();
    },
    [paintProgress],
  );

  const stopWalking = useCallback(() => {
    clear(walkTimer);
    setWalking(false);
  }, []);

  const startWalking = useCallback(() => {
    setWalking(true);
    clear(walkTimer);
    // never leave the UI dimmed if the corridor ignores the walk
    walkTimer.current = window.setTimeout(() => setWalking(false), 9500);
  }, []);

  /** Show a room's page; `delay` lets the balcony be seen first. */
  const openRoom = useCallback(
    (id: RoomId, delay = 0) => {
      clear(pendingOpen);
      stopWalking();
      if (roomRef.current === id) return; // already open or on its way
      roomRef.current = id;
      clear(closeTimer);
      setClosing(false);
      if (!returnFocus.current && document.activeElement instanceof HTMLElement) {
        returnFocus.current = document.activeElement;
      }
      setMenuOpen(false);
      clear(mountTimer);
      const ms = prefersReducedMotion() ? 0 : delay;
      if (ms <= 0) setRoom(id);
      else mountTimer.current = window.setTimeout(() => {
        mountTimer.current = null;
        setRoom(id);
      }, ms);
    },
    [stopWalking],
  );

  const closeRoom = useCallback(() => {
    if (!roomRef.current) return;
    roomRef.current = null;
    clear(mountTimer);
    // the camera starts backing out while the page slides away
    corridorRef.current?.exitRoom();
    const back = returnFocus.current;
    returnFocus.current = null;
    const finish = () => {
      closeTimer.current = null;
      setClosing(false);
      setRoom(null);
      requestAnimationFrame(() => back?.focus?.());
    };
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    setClosing(true);
    clear(closeTimer);
    closeTimer.current = window.setTimeout(finish, 250);
  }, []);

  /** From the menu: walk to the door in 3D, then step in; open at once without the corridor. */
  const goToDoor = useCallback(
    (id: RoomId) => {
      setMenuOpen(false);
      if (document.activeElement instanceof HTMLElement) returnFocus.current = document.activeElement;
      const corridor = corridorRef.current;
      if (!corridor) {
        // the 3D is still on its way: walk once it is there
        if (mode === 'loading') {
          startWalking();
          void start3d.current().then((c) => {
            if (c) {
              c.focusDoor(id);
              clear(pendingOpen);
              pendingOpen.current = window.setTimeout(() => {
                pendingOpen.current = null;
                openRoom(id);
              }, prefersReducedMotion() ? 800 : 14000);
            } else openRoom(id);
          });
          return;
        }
        openRoom(id);
        return;
      }
      // leaving one balcony for another: hide the page while the camera walks over
      roomRef.current = null;
      clear(mountTimer);
      clear(closeTimer);
      setClosing(false);
      setRoom(null);
      startWalking();
      corridor.focusDoor(id);
      // The corridor fires onEnter when the camera arrives; this is only a safety net.
      clear(pendingOpen);
      pendingOpen.current = window.setTimeout(() => {
        pendingOpen.current = null;
        openRoom(id);
      }, prefersReducedMotion() ? 800 : 14000);
    },
    [openRoom, startWalking, mode],
  );

  /** A click on the canvas while a door is under the pointer starts a walk. */
  const onCanvasClick = useCallback(() => {
    if (hoverRef.current && !roomRef.current) startWalking();
  }, [startWalking]);

  // The 3D starts at mount, behind the pencil loader (index.html), which stays until
  // 'sk-scene-ready'. The static poster is only seen if the loader gives up waiting first.
  useEffect(() => {
    let cancelled = false;
    let started: Promise<Corridor | null> | null = null;
    let fadeTimer = 0;
    const sceneReady = () => window.dispatchEvent(new Event('sk-scene-ready'));
    const goFlat = () => {
      setMode('flat');
      sceneReady();
    };

    const start = (): Promise<Corridor | null> => {
      if (started) return started;
      started = import('./sketch/Corridor')
        .then(({ Corridor }) => {
          if (cancelled || !hostRef.current) return null;
          try {
            const corridor = new Corridor(hostRef.current, doorDefs(langRef.current), {
              onEnter: (id) => openRoom(id, id === 'about' || id === 'projects' ? 120 : 450),
              onHover: (id) => {
                hoverRef.current = id;
                setHover(id);
              },
              onProgress: (p) => {
                progressValue.current = p;
                paintProgress();
              },
              onOffice: (inside) => setInOffice(inside),
            }, {
              name: CONTENT[langRef.current].cover.top,
              entrance: CONTENT[langRef.current].cover.title,
              projects: projectNames(langRef.current),
              about: aboutScreen(langRef.current),
              streetOnly: new URLSearchParams(location.search).has('poster'),
            });
            corridorRef.current = corridor;
            setMode('3d');
            // street and interior are drawn, uploaded and warmed up; show it after 8 s anyway
            let shown = false;
            const show = () => {
              clearTimeout(fadeTimer);
              if (cancelled || shown) return;
              shown = true;
              setReady(true);
              sceneReady();
            };
            fadeTimer = window.setTimeout(show, 8000);
            void corridor.ready.then(show, show);
            return corridor;
          } catch {
            goFlat();
            return null;
          }
        })
        .catch(() => {
          if (!cancelled) goFlat();
          return null;
        });
      return started;
    };
    start3d.current = start;

    // capturing the poster itself: show no chrome
    if (new URLSearchParams(location.search).has('poster')) {
      document.documentElement.classList.add('sk-poster-shot');
    }
    void start();

    return () => {
      cancelled = true;
      clearTimeout(fadeTimer);
      for (const ref of [pendingOpen, mountTimer, closeTimer, walkTimer]) clear(ref);
      corridorRef.current?.dispose();
      corridorRef.current = null;
    };
  }, [openRoom, paintProgress]);

  // Once the 3D is in, the poster leaves: at once behind the loader, with a short fade if the
  // loader is already gone (it stopped waiting).
  useEffect(() => {
    const poster = document.getElementById('sk-poster');
    if (!poster) return;
    if (ready || mode === 'flat') {
      if (mode === 'flat') return; // the flat doors keep the street as their backdrop
      if (!document.documentElement.classList.contains('sk-loaded')) {
        poster.remove();
        return;
      }
      poster.classList.add('is-gone');
      const t = window.setTimeout(() => poster.remove(), 900);
      return () => clearTimeout(t);
    }
  }, [ready, mode]);

  // The poster shows the sign in the page's language.
  useEffect(() => {
    const img = document.querySelector<HTMLImageElement>('#sk-poster img');
    const pic = document.getElementById('sk-poster');
    if (!img || !pic) return;
    pic.querySelectorAll('source').forEach((src) => {
      src.srcset = src.srcset.replace(/poster-(es|en)-/, `poster-${lang}-`);
    });
    img.src = img.src.replace(/poster-(es|en)-/, `poster-${lang}-`);
  }, [lang]);

  useEffect(() => {
    langRef.current = lang;
    document.documentElement.lang = lang;
    document.title = `Edwin Villalta | ${c.cover.title}`;
    corridorRef.current?.setLabels(doorDefs(lang), projectNames(lang), aboutScreen(lang));
    corridorRef.current?.setEntranceLabel(c.cover.title);
  }, [lang, c]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (room) closeRoom();
      else if (menuOpen) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [room, menuOpen, closeRoom]);

  return (
    <div
      className="sk-app"
      data-mode={mode}
      data-ready={ready || undefined}
      data-room={room ?? undefined}
      data-walking={walking || undefined}
    >
      <div
        ref={hostRef}
        className="sketch-canvas"
        onClick={onCanvasClick}
        role="img"
        aria-label={c.ui.canvasLabel}
        aria-hidden={room ? true : undefined}
      />
      <div className="sk-grain" aria-hidden="true" />
      {/* Graphite grain for the big handwritten words: a slight wobble plus speckled coverage. */}
      <svg className="sk-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="sk-pencil" x="-5%" y="-10%" width="110%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="wobble" />
          <feComponentTransfer in="noise" result="speck">
            <feFuncA type="linear" slope="1.5" intercept="0.05" />
          </feComponentTransfer>
          <feComposite in="wobble" in2="speck" operator="in" result="grainy" />
          <feMerge>
            <feMergeNode in="grainy" />
            <feMergeNode in="grainy" />
          </feMerge>
        </filter>
      </svg>

      <header className="sk-top" aria-hidden={room ? true : undefined}>
        <div className="sk-brand">
          <span className="sk-name sk-hand">Edwin Villalta</span>
          <span className="sk-role">{c.ui.role}</span>
        </div>
        <nav className="sk-nav" aria-label={t.menu}>
          <button
            type="button"
            className="sk-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="sk-door-menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            {t.doors}
          </button>
          <ul id="sk-door-menu" className="sk-door-menu" data-open={menuOpen}>
            {ROOM_ORDER.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  data-active={hover === id || room === id}
                  onClick={() => goToDoor(id)}
                >
                  {DOOR_LABELS[lang][id]}
                </button>
              </li>
            ))}
          </ul>
          <div className="sk-lang" role="group" aria-label={c.ui.langLabel}>
            {(['es', 'en'] as Lang[]).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {mode === 'loading' && walking && !document.getElementById('sk-poster') && (
        <p className="sk-loading sk-hand" role="status">
          {t.loading}
        </p>
      )}

      {(mode === '3d' || mode === 'loading') && !room && (
        <>
          <p className="sk-hint" hidden={walking}>
            {inOffice ? t.office : hover ? <strong className="sk-hand">{DOOR_LABELS[lang][hover]}</strong> : t.hint}
          </p>
          <div
            ref={mountProgress}
            className="sk-progress"
            role="progressbar"
            aria-label={t.progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span />
          </div>
        </>
      )}

      {mode === 'flat' && !room && (
        <main className="sk-flat">
          <h1 className="sk-hand">{t.flatTitle}</h1>
          <p>{t.flatNote}</p>
          <ul className="sk-flat-doors">
            {ROOM_ORDER.map((id, i) => (
              <li key={id}>
                <button type="button" onClick={() => openRoom(id)} style={{ ['--tilt' as string]: `${i % 2 ? 1.5 : -1.5}deg` }}>
                  <span className="sk-door-knob" aria-hidden="true" />
                  <span className="sk-hand">{DOOR_LABELS[lang][id]}</span>
                </button>
              </li>
            ))}
          </ul>
        </main>
      )}

      {room && <Room id={room} c={c} lang={lang} closing={closing} onClose={closeRoom} />}
    </div>
  );
}
