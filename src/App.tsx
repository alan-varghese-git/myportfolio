import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatedThemeToggler } from './components/AnimatedThemeToggler';
import { CustomCursor } from './components/CustomCursor';
import { CvModal } from './components/CvModal';
import { SkillDotIcon } from './components/SkillDotIcon';
import { SocialLinksModal } from './components/SocialLinksModal';
import {
  EXPERIENCES,
  PROJECTS,
  SKILLS,
  type ExperienceItem,
  type ProjectItem,
  type SocialLinks,
} from './data/portfolioData';
import { auth } from './lib/firebase';
import {
  DEFAULT_PORTFOLIO_CONTENT,
  checkIsAdmin,
  fetchPortfolioSnapshot,
  saveSocialLinksToFirestore,
  type PortfolioContent,
} from './lib/portfolioService';
import { createParticleField, type ParticleFieldController } from './lib/particleField';
import { createWordMorph, type WordMorphController } from './lib/wordMorph';

const THEME_STORAGE_KEY = 'theme';

function readInitialLight(): boolean {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light';
  } catch {
    return false;
  }
}

export default function App() {
  const [isLight, setIsLight] = useState<boolean>(readInitialLight);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [cvOpen, setCvOpen] = useState<boolean>(false);
  const [linksModalField, setLinksModalField] = useState<keyof SocialLinks | null>(null);
  const [linksModalOpen, setLinksModalOpen] = useState<boolean>(false);
  const [content, setContent] = useState<PortfolioContent>(DEFAULT_PORTFOLIO_CONTENT);
  const [projects, setProjects] = useState<ProjectItem[]>(PROJECTS);
  const [experiences, setExperiences] = useState<ExperienceItem[]>(EXPERIENCES);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  const socialLinks = content.socialLinks;

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wordsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const tlRef = useRef<HTMLDivElement | null>(null);
  const trRef = useRef<HTMLDivElement | null>(null);
  const blRef = useRef<HTMLDivElement | null>(null);
  const layersRef = useRef<HTMLDivElement | null>(null);

  const fieldRef = useRef<ParticleFieldController | null>(null);
  const wordsRef = useRef<WordMorphController | null>(null);

  // Sync theme attribute on document root & notify particle field
  useEffect(() => {
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isLight ? '#f4f4f1' : '#000000');
    }
    fieldRef.current?.setTheme(isLight);
  }, [isLight]);

  // Subscribe to Firebase Auth state & resolve admin role
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setIsAdmin(false);
        return;
      }
      checkIsAdmin(nextUser)
        .then((admin) => {
          if (active) setIsAdmin(admin);
        })
        .catch(() => {
          if (active) setIsAdmin(false);
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Load live public portfolio data from Firestore once auth initializes
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    fetchPortfolioSnapshot()
      .then((snap) => {
        if (!active) return;
        setContent(snap.content);
        setProjects(snap.projects);
        setExperiences(snap.experiences);
        window.requestAnimationFrame(() => wordsRef.current?.invalidate());
      })
      .catch(() => {
        // Keep bundled defaults if Firestore is unreachable
      });
    return () => {
      active = false;
    };
  }, [authReady]);

  // Pause keyboard section shortcuts when a modal is open
  useEffect(() => {
    document.body.dataset.modalOpen = cvOpen || linksModalOpen ? 'true' : 'false';
  }, [cvOpen, linksModalOpen]);

  // Initialize particle field & word-morph canvases once
  useEffect(() => {
    const bgCanvas = bgCanvasRef.current;
    const wordsCanvas = wordsCanvasRef.current;
    const trackEl = trackRef.current;
    if (!bgCanvas || !wordsCanvas || !trackEl) return;

    const getSections = () =>
      layersRef.current
        ? Array.from(layersRef.current.querySelectorAll<HTMLElement>('section'))
        : [];

    const field = createParticleField({
      canvas: bgCanvas,
      trackEl,
      navEl: navRef.current,
      getSections,
      onActiveIndexChange: (idx) => setActiveIndex(idx),
      onLayoutChange: () => wordsRef.current?.invalidate(),
      initialLight: document.documentElement.dataset.theme === 'light',
    });
    fieldRef.current = field;

    const words = createWordMorph({
      canvas: wordsCanvas,
      getSections,
      getTextTransition: () => field.getTextTransition(),
    });
    wordsRef.current = words;

    return () => {
      words.destroy();
      field.destroy();
      wordsRef.current = null;
      fieldRef.current = null;
    };
  }, []);

  // Subtle mouse-driven floating motion for side chrome (desktop hover pointers only)
  useEffect(() => {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!finePointer.matches) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let raf = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetX = (e.clientX / w - 0.5) * 2;
      targetY = (e.clientY / h - 0.5) * 2;
    };

    const onPointerLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (mq.matches) {
        if (tlRef.current) tlRef.current.style.transform = '';
        if (trRef.current) trRef.current.style.transform = '';
        if (navRef.current) navRef.current.style.transform = '';
        if (blRef.current) blRef.current.style.transform = '';
        return;
      }

      curX += (targetX - curX) * 0.065;
      curY += (targetY - curY) * 0.065;

      const isDesktopNav = window.innerWidth > 980;
      if (tlRef.current) {
        tlRef.current.style.transform = `translate3d(${(curX * 9).toFixed(2)}px, ${(curY * 7).toFixed(2)}px, 0)`;
      }
      if (trRef.current) {
        trRef.current.style.transform = `translate3d(${(curX * 10).toFixed(2)}px, ${(curY * 7.5).toFixed(2)}px, 0)`;
      }
      if (navRef.current) {
        navRef.current.style.transform = isDesktopNav
          ? `translate3d(${(curX * 8).toFixed(2)}px, ${(curY * 8).toFixed(2)}px, 0)`
          : '';
      }
      if (blRef.current) {
        blRef.current.style.transform = `translate3d(${(curX * 7).toFixed(2)}px, ${(curY * 6).toFixed(2)}px, 0)`;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  // Keep the active section pill centered in the horizontal mobile bottom bar without touching vertical scroll
  useEffect(() => {
    const nav = navRef.current;
    if (window.innerWidth > 980 || !nav) return;
    const activeLink = nav.querySelector<HTMLElement>('a.on');
    if (activeLink && activeLink.offsetParent !== null) {
      const targetLeft = activeLink.offsetLeft - (nav.clientWidth - activeLink.offsetWidth) / 2;
      nav.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
  }, [activeIndex]);

  const applyTheme = useCallback((next: boolean) => {
    document.documentElement.dataset.theme = next ? 'light' : 'dark';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', next ? '#f4f4f1' : '#000000');
    }
    fieldRef.current?.setTheme(next);
    setIsLight(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? 'light' : 'dark');
    } catch {
      // Storage unavailable
    }
  }, []);

  const goToSection = useCallback((index: number, e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    fieldRef.current?.goTo(index);
  }, []);

  const handleSaveLinks = useCallback(
    async (next: SocialLinks) => {
      const saved = await saveSocialLinksToFirestore(next, content);
      setContent((prev) => ({ ...prev, socialLinks: saved }));
    },
    [content]
  );

  const handleSocialClick = useCallback(
    (key: keyof SocialLinks, e: React.MouseEvent<HTMLAnchorElement>) => {
      const url = socialLinks[key];
      if (!url) {
        e.preventDefault();
        setLinksModalField(key);
        setLinksModalOpen(true);
      }
    },
    [socialLinks]
  );

  return (
    <>
      <canvas id="c" ref={bgCanvasRef} aria-hidden="true" />
      <canvas id="words" ref={wordsCanvasRef} aria-hidden="true" />

      <div id="stage">
        <div id="layers" ref={layersRef}>
          <section id="home">
            <h1>I’m {content.name}.</h1>
            <p>{content.shortTitle}</p>
          </section>

          <section id="about">
            <h2>{content.aboutHeadline}</h2>
            <p>{content.aboutBio}</p>
          </section>

          <section id="skills">
            <h2>My expertise</h2>
            <ul className="skills-grid">
              {SKILLS.map((skill) => (
                <li key={skill.id}>
                  <SkillDotIcon
                    skill={skill}
                    isLight={isLight}
                    isActive={activeIndex === 2}
                  />
                  {skill.label}
                </li>
              ))}
            </ul>
          </section>

          {projects.map((project) => (
            <section key={project.id} id={project.id}>
              <h2>{project.title}</h2>
              <p className="meta">{project.meta}</p>
            </section>
          ))}

          <section id="experience">
            <h2>Experiences and certifications</h2>
            <ul className="two">
              {experiences.map((item) => (
                <li key={`${item.title}-${item.organization}`}>
                  <b>{item.title}</b>
                  <span>{item.organization}</span>
                </li>
              ))}
            </ul>
          </section>

          <section id="publication">
            <h2>Publication</h2>
            <p>
              <b>{content.publicationTitle}</b>
            </p>
            <p className="by">{content.publicationCredit}</p>
          </section>

          <section id="contact">
            <h2>Say hello.</h2>
            <p>
              <a className="lnk" href={`mailto:${content.contactEmail}`}>
                Email
              </a>
              <a
                className="lnk"
                href={socialLinks.instagram || '#contact'}
                target={socialLinks.instagram ? '_blank' : undefined}
                rel={socialLinks.instagram ? 'noreferrer noopener' : undefined}
                title={socialLinks.instagram ? 'Instagram' : 'Set your Instagram URL'}
                onClick={(e) => handleSocialClick('instagram', e)}
              >
                Instagram
              </a>
              <a
                className="lnk"
                href={socialLinks.linkedin || '#contact'}
                target={socialLinks.linkedin ? '_blank' : undefined}
                rel={socialLinks.linkedin ? 'noreferrer noopener' : undefined}
                title={socialLinks.linkedin ? 'LinkedIn' : 'Set your LinkedIn URL'}
                onClick={(e) => handleSocialClick('linkedin', e)}
              >
                LinkedIn
              </a>
              <a
                className="lnk"
                href={socialLinks.github || '#contact'}
                target={socialLinks.github ? '_blank' : undefined}
                rel={socialLinks.github ? 'noreferrer noopener' : undefined}
                title={socialLinks.github ? 'GitHub' : 'Set your GitHub URL'}
                onClick={(e) => handleSocialClick('github', e)}
              >
                GitHub
              </a>
              <button
                type="button"
                className="lnk"
                onClick={() => setCvOpen(true)}
                title="Preview, print, or download CV"
              >
                Download CV
              </button>
            </p>
          </section>
        </div>
      </div>

      <div id="track" ref={trackRef} aria-hidden="true" />

      <div className="ui" id="tl" ref={tlRef}>
        <b>{content.name}</b>
        <div>{content.shortTitle}</div>
        <div className="links">
          <a
            href={socialLinks.linkedin || '#contact'}
            target={socialLinks.linkedin ? '_blank' : undefined}
            rel={socialLinks.linkedin ? 'noreferrer noopener' : undefined}
            title={socialLinks.linkedin ? 'LinkedIn' : 'Set your LinkedIn URL'}
            onClick={(e) => handleSocialClick('linkedin', e)}
          >
            LinkedIn
          </a>
          {' · '}
          <a
            href={socialLinks.github || '#contact'}
            target={socialLinks.github ? '_blank' : undefined}
            rel={socialLinks.github ? 'noreferrer noopener' : undefined}
            title={socialLinks.github ? 'GitHub' : 'Set your GitHub URL'}
            onClick={(e) => handleSocialClick('github', e)}
          >
            GitHub
          </a>
        </div>
      </div>

      <div className="ui" id="tr" ref={trRef}>
        <b>{content.location}</b>
        <div>{content.institution}</div>
      </div>

      <div className="ui" id="bl" ref={blRef}>
        <AnimatedThemeToggler isLight={isLight} onToggle={applyTheme} />
      </div>

      <nav className="ui" id="nav" ref={navRef} aria-label="Sections">
        <a
          href="#home"
          className={activeIndex === 0 ? 'on' : undefined}
          onClick={(e) => goToSection(0, e)}
        >
          Home
        </a>
        <a
          href="#about"
          className={activeIndex === 1 ? 'on' : undefined}
          onClick={(e) => goToSection(1, e)}
        >
          About
        </a>
        <a
          href="#skills"
          className={activeIndex === 2 ? 'on' : undefined}
          onClick={(e) => goToSection(2, e)}
        >
          Skills
        </a>
        <a
          href={`#${projects[0]?.id || 'work-attendance'}`}
          className={`mob${activeIndex >= 3 && activeIndex <= 6 ? ' on' : ''}`}
          onClick={(e) => goToSection(3, e)}
        >
          Work
        </a>
        <div className="grp">Work</div>
        {projects.map((project, idx) => {
          const sectionIndex = 3 + idx;
          return (
            <a
              key={project.id}
              href={`#${project.id}`}
              className={`sub${activeIndex === sectionIndex ? ' on' : ''}`}
              onClick={(e) => goToSection(sectionIndex, e)}
            >
              {project.navLabel}
            </a>
          );
        })}
        <a
          href="#experience"
          className={activeIndex === 7 ? 'on' : undefined}
          onClick={(e) => goToSection(7, e)}
        >
          Experience
        </a>
        <a
          href="#publication"
          className={activeIndex === 8 ? 'on' : undefined}
          onClick={(e) => goToSection(8, e)}
        >
          Publication
        </a>
        <a
          href="#contact"
          className={activeIndex === 9 ? 'on' : undefined}
          onClick={(e) => goToSection(9, e)}
        >
          Contact
        </a>
      </nav>

      <CvModal
        open={cvOpen}
        content={content}
        projects={projects}
        experiences={experiences}
        onClose={() => setCvOpen(false)}
      />
      <SocialLinksModal
        open={linksModalOpen}
        focusField={linksModalField}
        contactEmail={content.contactEmail}
        links={socialLinks}
        user={user}
        isAdmin={isAdmin}
        onSave={handleSaveLinks}
        onClose={() => setLinksModalOpen(false)}
      />
      <CustomCursor />
    </>
  );
}
