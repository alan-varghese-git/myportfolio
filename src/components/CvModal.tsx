import { useEffect } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  SKILLS,
  type ExperienceItem,
  type ProjectItem,
} from '../data/portfolioData';
import type { PortfolioContent } from '../lib/portfolioService';

interface CvModalProps {
  open: boolean;
  content: PortfolioContent;
  projects: ProjectItem[];
  experiences: ExperienceItem[];
  onClose: () => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStandaloneCvHtml(
  content: PortfolioContent,
  projects: ProjectItem[],
  experiences: ExperienceItem[]
): string {
  const skillsList = SKILLS.map((s) => escapeHtml(s.label)).join(' · ');
  const projectsHtml = projects
    .map((p) => `<li><strong>${escapeHtml(p.title)}</strong> — ${escapeHtml(p.meta)}</li>`)
    .join('');
  const experiencesHtml = experiences
    .map((e) => `<li><strong>${escapeHtml(e.title)}</strong> — ${escapeHtml(e.organization)}</li>`)
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(content.name)} — Curriculum Vitae</title>
<style>
  body { font-family: Figtree, system-ui, -apple-system, sans-serif; color: #161616; max-width: 740px; margin: 48px auto; padding: 0 24px; line-height: 1.6; }
  h1 { font-size: 28px; margin: 0 0 4px; letter-spacing: -0.02em; }
  .sub { color: #555; font-size: 14px; margin: 0 0 24px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.14em; color: #666; border-bottom: 1px solid #e5e5e5; padding-bottom: 6px; margin: 28px 0 12px; }
  ul { margin: 0; padding-left: 18px; }
  li { margin-bottom: 6px; font-size: 14px; }
  p { margin: 0 0 10px; font-size: 14px; }
</style>
</head>
<body>
  <h1>${escapeHtml(content.name)}</h1>
  <p class="sub">${escapeHtml(content.shortTitle)} · ${escapeHtml(content.institution)} · ${escapeHtml(content.location)} · ${escapeHtml(content.contactEmail)}</p>

  <h2>Profile</h2>
  <p>${escapeHtml(content.aboutBio)}</p>

  <h2>Skills</h2>
  <p>${skillsList}</p>

  <h2>Projects</h2>
  <ul>${projectsHtml}</ul>

  <h2>Experiences &amp; Certifications</h2>
  <ul>${experiencesHtml}</ul>

  <h2>Publication</h2>
  <p><strong>${escapeHtml(content.publicationTitle)}</strong><br />${escapeHtml(content.publicationCredit)}</p>
</body>
</html>`;
}

export function CvModal({ open, content, projects, experiences, onClose }: CvModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownload = () => {
    const html = buildStandaloneCvHtml(content, projects, experiences);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Alan-Varghese-CV.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-modal-title"
      onClick={onClose}
    >
      <div
        className="cv-print-sheet relative w-full max-w-2xl max-h-[85dvh] overflow-y-auto overscroll-contain rounded-xl border p-5 sm:p-8 text-left"
        style={{
          background: 'var(--panel)',
          borderColor: 'var(--panel-border)',
          color: 'var(--fg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b" style={{ borderColor: 'var(--line)' }}>
          <div>
            <h2
              id="cv-modal-title"
              className="text-xl sm:text-2xl font-semibold tracking-tight"
              style={{ color: 'var(--strong)' }}
            >
              {content.name}
            </h2>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--mut)' }}>
              {content.shortTitle} · {content.institution} · {content.location}
            </p>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--faint)' }}>
              {content.contactEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CV preview"
            className="p-2 rounded-lg transition-opacity hover:opacity-100 opacity-70"
            style={{ color: 'var(--strong)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 space-y-6 text-sm leading-relaxed">
          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] mb-2" style={{ color: 'var(--faint)' }}>
              About
            </h3>
            <p style={{ color: 'var(--body)' }}>{content.aboutBio}</p>
          </div>

          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] mb-2" style={{ color: 'var(--faint)' }}>
              Technical Expertise
            </h3>
            <p style={{ color: 'var(--body)' }}>
              {SKILLS.map((s) => s.label).join(' · ')}
            </p>
          </div>

          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] mb-2.5" style={{ color: 'var(--faint)' }}>
              Projects
            </h3>
            <ul className="space-y-2">
              {projects.map((project) => (
                <li key={project.id} className="flex items-baseline justify-between gap-4">
                  <span className="font-medium" style={{ color: 'var(--strong)' }}>
                    {project.title}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] mb-2.5" style={{ color: 'var(--faint)' }}>
              Experiences &amp; Certifications
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {experiences.map((exp) => (
                <div key={`${exp.title}-${exp.organization}`}>
                  <div className="font-medium" style={{ color: 'var(--strong)' }}>
                    {exp.title}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--faint)' }}>
                    {exp.organization}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] mb-2" style={{ color: 'var(--faint)' }}>
              Publication
            </h3>
            <div className="font-medium" style={{ color: 'var(--strong)' }}>
              {content.publicationTitle}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--faint)' }}>
              {content.publicationCredit}
            </div>
          </div>
        </div>

        <div
          className="mt-7 pt-5 border-t flex flex-wrap items-center justify-end gap-3"
          style={{ borderColor: 'var(--line)' }}
        >
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0"
            style={{
              borderColor: 'var(--line)',
              color: 'var(--strong)',
            }}
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
            style={{
              background: 'var(--strong)',
              color: 'var(--bg)',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            Download CV
          </button>
        </div>
      </div>
    </div>
  );
}
