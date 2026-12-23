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
  /** The same on a touch screen, and what its button for the next door says. */
  hintTouch: string;
  officeTouch: string;
  goIn: string;
  office: string;
  /** On the post-it in the void behind the last door. */
  note: string;
  doors: string;
  close: string;
  back: string;
  loading: string;
  flatTitle: string;
  flatNote: string;
  openCase: string;
  progress: string;
  menu: string;
  deck: string;
  prev: string;
  next: string;
  play: string;
  pause: string;
  studies: string;
  trophyHint: string;
  prevTrophy: string;
  nextTrophy: string;
  allTrophies: string;
}> = {
  es: {
    hint: 'Desplázate para caminar por el pasillo · haz clic en una puerta',
    hintTouch: 'Desliza hacia arriba para caminar · toca una puerta',
    officeTouch: 'Desliza para mirar alrededor · toca para volver',
    goIn: 'Entrar a',
    note: 'Cuarto en desarrollo, en pausa hasta ser aceptado en un puesto laboral',
    office: 'Arrastra o usa las flechas para mirar alrededor. Haz clic o pulsa Esc para volver al pasillo',
    doors: 'Puertas',
    close: 'Salir de la sala',
    back: 'Volver a la galería',
    loading: 'Afilando el lápiz…',
    flatTitle: 'Elige una puerta',
    flatNote: 'Tu navegador no puede mostrar el pasillo 3D, pero todas las salas siguen aquí.',
    openCase: 'Ver detalle',
    progress: 'Recorrido del pasillo',
    menu: 'Menú de puertas',
    deck: 'presentación',
    prev: 'Diapositiva anterior',
    next: 'Diapositiva siguiente',
    play: 'Reproducir la presentación',
    pause: 'Pausar la presentación',
    studies: 'ESTUDIOS',
    trophyHint: 'Elige un trofeo para verlo de cerca',
    prevTrophy: 'Trofeo anterior',
    nextTrophy: 'Trofeo siguiente',
    allTrophies: 'Ver todos los trofeos',
  },
  en: {
    hint: 'Scroll to walk down the hallway · click a door',
    hintTouch: 'Swipe up to walk · tap a door',
    officeTouch: 'Swipe to look around · tap to go back',
    goIn: 'Go into',
    note: 'Room in development, on hold until I land a job',
    office: 'Drag or use the arrow keys to look around. Click or press Esc to return to the hallway',
    doors: 'Doors',
    close: 'Leave the room',
    back: 'Back to the gallery',
    loading: 'Sharpening the pencil…',
    flatTitle: 'Pick a door',
    flatNote: "Your browser can't show the 3D hallway, but every room is still here.",
    openCase: 'See details',
    progress: 'Hallway progress',
    menu: 'Door menu',
    deck: 'slide deck',
    prev: 'Previous slide',
    next: 'Next slide',
    play: 'Play the presentation',
    pause: 'Pause the presentation',
    studies: 'STUDIES',
    trophyHint: 'Pick a trophy to see it up close',
    prevTrophy: 'Previous trophy',
    nextTrophy: 'Next trophy',
    allTrophies: 'See all the trophies',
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

/** Fingers instead of a mouse: other words, and a button for the next door. Follows a tablet's mouse coming and going. */
function useTouch(): boolean {
  const [touch, setTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const on = () => setTouch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return touch;
}

/** The projects proper: the gallery's last card, about QA, has no logo and is not one. */
function projectNames(lang: Lang): string[] {
  return CONTENT[lang].cases.filter((k) => k.logo).map((k) => k.name);
}

/** The short version of the profile, drawn on the laptop until the page itself covers its display. */
function aboutScreen(lang: Lang) {
  const { profile, ui } = CONTENT[lang];
  return { name: 'Edwin Villalta', role: ui.role, lines: profile.facts.map(([, v]) => v) };
}

/** The pages of the book on the reception's counter, until the page itself covers them. */
function contactBook(lang: Lang) {
  const k = CONTENT[lang].contact;
  return { title: k.title, lines: [EMAIL, LINKEDIN_LABEL, k.location] };
}

/** What the TV of the skills room shows until the presentation itself covers it. */
function firstSlide(lang: Lang) {
  const { kicker, title, groups } = CONTENT[lang].skills;
  return { kicker, title, items: groups.map((g) => g.head) };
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

/** One pencil icon per group of skills, in the order of the content. */
const SKILL_ICONS = [
  'M14 14 L4 24 L14 34 M34 14 L44 24 L34 34 M28 8 L20 40',
  'M24 4 L41 11 V23 C41 34 33 41 24 45 C15 41 7 34 7 23 V11 Z M16 24 L22 30 L33 17',
  'M24 16 A8 8 0 1 0 24 32 A8 8 0 1 0 24 16 M24 4 V11 M24 37 V44 M4 24 H11 M37 24 H44 M10 10 L15 15 M33 33 L38 38 M38 10 L33 15 M15 33 L10 38',
  'M8 11 C8 3 40 3 40 11 C40 19 8 19 8 11 V37 C8 45 40 45 40 37 V11 M8 24 C8 32 40 32 40 24',
  'M13 13 V35 M13 24 C13 24 35 26 35 14 M13 4 A4.5 4.5 0 1 0 13 13 A4.5 4.5 0 1 0 13 4 M13 35 A4.5 4.5 0 1 0 13 44 A4.5 4.5 0 1 0 13 35 M35 5 A4.5 4.5 0 1 0 35 14 A4.5 4.5 0 1 0 35 5',
  'M24 12 C18 6 10 6 4 8 V38 C10 36 18 36 24 42 C30 36 38 36 44 38 V8 C38 6 30 6 24 12 V42',
];
const SLIDE_MS = 6000;

/** The skills as a slide deck, shown on the room's TV. It plays by itself until someone takes over. */
function SkillsDeck({ c, lang }: { c: Content; lang: Lang }) {
  const { groups } = c.skills;
  const t = UI_TEXT[lang];
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [held, setHeld] = useState(false);
  const n = groups.length;

  useEffect(() => {
    if (!playing || held) return;
    const id = window.setTimeout(() => setAt((i) => (i + 1) % n), SLIDE_MS);
    return () => clearTimeout(id);
  }, [at, playing, held, n]);

  const go = useCallback(
    (i: number) => {
      setPlaying(false);
      setAt((i + n) % n);
    },
    [n],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(at + 1);
      else if (e.key === 'ArrowLeft') go(at - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [at, go]);

  const g = groups[at];
  return (
    <section className="sk-deck" aria-roledescription={t.deck} aria-label={c.skills.title}>
      <div
        className="sk-slide"
        key={at}
        aria-live={playing ? 'off' : 'polite'}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
      >
        <svg className="sk-slide-icon" viewBox="0 0 48 48" aria-hidden="true">
          <path d={SKILL_ICONS[at % SKILL_ICONS.length]} />
        </svg>
        <div>
          <h3 className="sk-hand">{g.head}</h3>
          <ul className="sk-slide-items">
            {g.text.split(/, | · /).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="sk-deck-nav">
        <button type="button" onClick={() => go(at - 1)} aria-label={t.prev}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" /></svg>
        </button>
        <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? t.pause : t.play}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? 'M9 6 V18 M15 6 V18' : 'M8 5 L18 12 L8 19 Z'} /></svg>
        </button>
        <button type="button" onClick={() => go(at + 1)} aria-label={t.next}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 L16 12 L9 19" /></svg>
        </button>
        <span className="sk-deck-dots">
          {groups.map((x, i) => (
            <button key={x.head} type="button" aria-label={x.head} aria-current={i === at || undefined} onClick={() => go(i)} />
          ))}
        </span>
        <span className="sk-deck-count" aria-hidden="true">
          {at + 1} / {n}
        </span>
      </div>
    </section>
  );
}

/** On the TV the skills are a slide deck; beside the view, or without 3D, a plain list (sketch.css shows one of the two). */
function SkillsRoom({ c, lang }: { c: Content; lang: Lang }) {
  const s = c.skills;
  return (
    <>
      <RoomHeading kicker={s.kicker} title={s.title} />
      <SkillsDeck c={c} lang={lang} />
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

interface Award {
  kind: 'degree' | 'certificate' | 'language';
  /** The group it belongs to, as the list names it. */
  group: string;
  label: string;
  meta: string;
  text: string;
}

/** One trophy per study, certification and language. */
function awards(lang: Lang): Award[] {
  const e = CONTENT[lang].education;
  return [
    ...e.studies.map((x): Award => ({ kind: 'degree', group: UI_TEXT[lang].studies, label: x.head ?? x.text, meta: x.meta ?? '', text: x.text })),
    ...e.certs.map((x): Award => ({ kind: 'certificate', group: e.certsLabel, label: x.text, meta: x.meta ?? '', text: '' })),
    ...e.langs.map((x): Award => ({ kind: 'language', group: e.langsLabel, label: x.head ?? '', meta: x.text, text: '' })),
  ];
}

/** Over the trophy room: a row of names to choose from, and the details of the trophy the camera stands at. */
function TrophyGuide({ lang, at, onSelect }: { lang: Lang; at: number | null; onSelect: (i: number | null) => void }) {
  const t = UI_TEXT[lang];
  const list = awards(lang);
  const n = list.length;
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (at !== null) cardRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onSelect(at === null ? 0 : (at + 1) % n);
      else if (e.key === 'ArrowLeft') onSelect(at === null ? n - 1 : (at - 1 + n) % n);
      else if (e.key === 'Escape' && at !== null) {
        // first back to the whole row; the next Escape leaves the room
        e.stopImmediatePropagation();
        onSelect(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [at, n, onSelect]);

  if (at === null) {
    return (
      <div className="sk-trophy-row">
        <p className="sk-hand">{t.trophyHint}</p>
        <ul>
          {list.map((a, i) => (
            <li key={a.label}>
              <button type="button" onClick={() => onSelect(i)}>
                <span>{a.group}</span>
                {a.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const a = list[at];
  return (
    <div className="sk-trophy-card" ref={cardRef} tabIndex={-1} key={at}>
      <p className="sk-kicker">{a.group}</p>
      <h3 className="sk-hand">{a.label}</h3>
      {a.meta && <p className="sk-trophy-meta">{a.meta}</p>}
      {a.text && a.text !== a.label && <p className="sk-body">{a.text}</p>}
      <div className="sk-trophy-nav">
        <button type="button" onClick={() => onSelect((at - 1 + n) % n)} aria-label={t.prevTrophy}>
          ←
        </button>
        <span>
          {at + 1} / {n}
        </span>
        <button type="button" onClick={() => onSelect((at + 1) % n)} aria-label={t.nextTrophy}>
          →
        </button>
        <button type="button" className="sk-link-btn" onClick={() => onSelect(null)}>
          {t.allTrophies}
        </button>
      </div>
    </div>
  );
}

function EducationRoom({ c }: { c: Content }) {
  const e = c.education;
  return (
    <>
      <RoomHeading kicker={e.kicker} title={e.title} />
      <div className="sk-studies">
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
              {LINKEDIN_LABEL.replace(/[^/]*$/, '')}
              <wbr />
              {LINKEDIN_LABEL.replace(/^.*\//, '')}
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
      return <SkillsRoom c={c} lang={lang} />;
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
  trophy,
  onTrophy,
}: {
  id: RoomId;
  c: Content;
  lang: Lang;
  closing: boolean;
  onClose: () => void;
  trophy: number | null;
  onTrophy: (i: number | null) => void;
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
        {id === 'education' && <TrophyGuide lang={lang} at={trophy} onSelect={onTrophy} />}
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
  /** The next door ahead in the hallway. */
  const [near, setNear] = useState<RoomId | null>(null);
  const touch = useTouch();
  const [inOffice, setInOffice] = useState(false);
  /** The trophy the camera stands at in the education room; null for the whole row. */
  const [trophy, setTrophy] = useState<number | null>(null);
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

  const c = CONTENT[lang];
  const t = UI_TEXT[lang];

  useEffect(() => {
    if (room !== 'education') setTrophy(null);
    else void corridorRef.current?.focusTrophy(trophy);
  }, [room, trophy]);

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
              onEnter: (id) => openRoom(id, 120),
              onHover: (id) => setHover(id),
              onWalk: startWalking,
              onNear: (id) => setNear(id),
              onProgress: (p) => {
                progressValue.current = p;
                paintProgress();
              },
              onOffice: (inside) => setInOffice(inside),
              onTrophy: (i) => setTrophy(i),
            }, {
              name: CONTENT[langRef.current].cover.top,
              entrance: CONTENT[langRef.current].cover.title,
              projects: projectNames(langRef.current),
              about: aboutScreen(langRef.current),
              slide: firstSlide(langRef.current),
              book: contactBook(langRef.current),
              note: UI_TEXT[langRef.current].note,
              trophies: awards(langRef.current),
              trophiesTitle: CONTENT[langRef.current].education.title,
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
  }, [openRoom, paintProgress, startWalking]);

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
    corridorRef.current?.setLabels(doorDefs(lang), projectNames(lang), aboutScreen(lang), firstSlide(lang), contactBook(lang));
    corridorRef.current?.setTrophies(awards(lang), CONTENT[lang].education.title);
    corridorRef.current?.setNote(UI_TEXT[lang].note);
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
        onPointerDown={() => setMenuOpen(false)}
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
          <p role="status" style={{ position: 'absolute', width: 1, height: 1, margin: 0, overflow: 'hidden', clipPath: 'inset(50%)' }}>
            {inOffice ? t.note : ''}
          </p>
          {touch && near && !inOffice ? (
            <button type="button" className="sk-hint sk-go" data-door={near} hidden={walking} onClick={() => goToDoor(near)}>
              {t.goIn} <strong className="sk-hand">{DOOR_LABELS[lang][near]}</strong>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12 H19 M13 6 L19 12 L13 18" />
              </svg>
            </button>
          ) : (
            <p className="sk-hint" hidden={walking}>
              {inOffice ? (
                touch ? t.officeTouch : t.office
              ) : hover ? (
                <strong className="sk-hand">{DOOR_LABELS[lang][hover]}</strong>
              ) : touch ? (
                t.hintTouch
              ) : (
                t.hint
              )}
            </p>
          )}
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

      {room && <Room id={room} c={c} lang={lang} closing={closing} onClose={closeRoom} trophy={trophy} onTrophy={setTrophy} />}
    </div>
  );
}
