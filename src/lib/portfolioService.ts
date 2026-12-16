import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_SOCIAL_LINKS,
  EXPERIENCES,
  PROFILE,
  PROJECTS,
  PUBLICATION,
  type ExperienceItem,
  type ProjectItem,
  type SocialLinks,
} from '../data/portfolioData';
import { auth, db } from './firebase';
import { OperationType, handleFirestoreError } from './firestoreErrors';

export const BOOTSTRAP_ADMIN_EMAIL = 'alanvarghese2023@gmail.com';

// Verbatim constraints synchronized with firebase-blueprint.json and firestore.rules
export const BLUEPRINT_LIMITS = {
  idRegex: /^[a-zA-Z0-9_-]{1,128}$/,
  emailRegex: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  optionalUrlRegex: /^($|https?:\/\/.{1,290})$/,
  nameMax: 80,
  shortTitleMax: 100,
  locationMax: 80,
  institutionMax: 120,
  contactEmailMax: 120,
  aboutHeadlineMax: 120,
  aboutBioMax: 600,
  publicationTitleMax: 200,
  publicationCreditMax: 240,
  urlMax: 300,
  projectNavLabelMax: 40,
  projectTitleMax: 160,
  projectMetaMax: 60,
  experienceTitleMax: 120,
  experienceOrgMax: 160,
} as const;

export interface PortfolioContent {
  name: string;
  shortTitle: string;
  location: string;
  institution: string;
  contactEmail: string;
  aboutHeadline: string;
  aboutBio: string;
  publicationTitle: string;
  publicationCredit: string;
  socialLinks: SocialLinks;
}

export interface PortfolioSnapshot {
  content: PortfolioContent;
  projects: ProjectItem[];
  experiences: ExperienceItem[];
  hasRemoteSiteContent: boolean;
}

export const DEFAULT_PORTFOLIO_CONTENT: PortfolioContent = {
  name: PROFILE.name,
  shortTitle: PROFILE.shortTitle,
  location: PROFILE.location,
  institution: PROFILE.institution,
  contactEmail: PROFILE.email,
  aboutHeadline: PROFILE.aboutHeadline,
  aboutBio: PROFILE.aboutBio,
  publicationTitle: PUBLICATION.title,
  publicationCredit: PUBLICATION.credit,
  socialLinks: { ...DEFAULT_SOCIAL_LINKS },
};

function clampText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function normalizeOptionalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (withScheme.length > BLUEPRINT_LIMITS.urlMax || !BLUEPRINT_LIMITS.optionalUrlRegex.test(withScheme)) {
    throw new Error('URL must start with http:// or https:// and be under 300 characters.');
  }
  return withScheme;
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAP_ADMIN_EMAIL) return true;

  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPortfolioSnapshot(): Promise<PortfolioSnapshot> {
  let content: PortfolioContent = {
    ...DEFAULT_PORTFOLIO_CONTENT,
    socialLinks: { ...DEFAULT_PORTFOLIO_CONTENT.socialLinks },
  };
  let hasRemoteSiteContent = false;
  let projects: ProjectItem[] = PROJECTS;
  let experiences: ExperienceItem[] = EXPERIENCES;

  // 1. Fetch singleton site_content/main (1 read)
  try {
    const siteSnap = await getDoc(doc(db, 'site_content', 'main'));
    if (siteSnap.exists()) {
      const data = siteSnap.data();
      hasRemoteSiteContent = true;
      content = {
        name: typeof data.name === 'string' && data.name ? data.name : PROFILE.name,
        shortTitle:
          typeof data.shortTitle === 'string' && data.shortTitle
            ? data.shortTitle
            : PROFILE.shortTitle,
        location:
          typeof data.location === 'string' && data.location ? data.location : PROFILE.location,
        institution:
          typeof data.institution === 'string' && data.institution
            ? data.institution
            : PROFILE.institution,
        contactEmail:
          typeof data.contactEmail === 'string' && data.contactEmail
            ? data.contactEmail
            : PROFILE.email,
        aboutHeadline:
          typeof data.aboutHeadline === 'string' && data.aboutHeadline
            ? data.aboutHeadline
            : PROFILE.aboutHeadline,
        aboutBio:
          typeof data.aboutBio === 'string' && data.aboutBio ? data.aboutBio : PROFILE.aboutBio,
        publicationTitle:
          typeof data.publicationTitle === 'string' && data.publicationTitle
            ? data.publicationTitle
            : PUBLICATION.title,
        publicationCredit:
          typeof data.publicationCredit === 'string' && data.publicationCredit
            ? data.publicationCredit
            : PUBLICATION.credit,
        socialLinks: {
          linkedin:
            typeof data.linkedinUrl === 'string' && data.linkedinUrl
              ? data.linkedinUrl
              : DEFAULT_SOCIAL_LINKS.linkedin,
          github:
            typeof data.githubUrl === 'string' && data.githubUrl
              ? data.githubUrl
              : DEFAULT_SOCIAL_LINKS.github,
          instagram:
            typeof data.instagramUrl === 'string' && data.instagramUrl
              ? data.instagramUrl
              : DEFAULT_SOCIAL_LINKS.instagram,
        },
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'site_content/main');
  }

  // 2. Fetch published projects (bounded query; keep 4 scene slots aligned when remote entries exist)
  try {
    const q = query(collection(db, 'projects'), where('published', '==', true), limit(20));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const remote = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            navLabel: typeof data.navLabel === 'string' ? data.navLabel : d.id,
            title: typeof data.title === 'string' ? data.title : d.id,
            meta: typeof data.meta === 'string' ? data.meta : 'Project',
            order: typeof data.order === 'number' ? data.order : 99,
          };
        })
        .sort((a, b) => a.order - b.order)
        .slice(0, PROJECTS.length)
        .map(({ id, navLabel, title, meta }) => ({ id, navLabel, title, meta }));

      if (remote.length === PROJECTS.length) {
        projects = remote;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }

  // 3. Fetch published experiences (bounded query)
  try {
    const q = query(collection(db, 'experiences'), where('published', '==', true), limit(30));
    const snap = await getDocs(q);
    if (!snap.empty) {
      experiences = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            title: typeof data.title === 'string' ? data.title : '',
            organization: typeof data.organization === 'string' ? data.organization : '',
            order: typeof data.order === 'number' ? data.order : 99,
          };
        })
        .filter((item) => item.title && item.organization)
        .sort((a, b) => a.order - b.order)
        .map(({ title, organization }) => ({ title, organization }));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'experiences');
  }

  return { content, projects, experiences, hasRemoteSiteContent };
}

export async function saveSocialLinksToFirestore(
  links: SocialLinks,
  baseContent: PortfolioContent
): Promise<SocialLinks> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Please sign in with your verified Google admin account first.');
  }

  const sanitized: SocialLinks = {
    linkedin: normalizeOptionalUrl(links.linkedin),
    github: normalizeOptionalUrl(links.github),
    instagram: normalizeOptionalUrl(links.instagram),
  };

  const ref = doc(db, 'site_content', 'main');
  const path = 'site_content/main';

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        linkedinUrl: sanitized.linkedin,
        githubUrl: sanitized.github,
        instagramUrl: sanitized.instagram,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const contactEmail = clampText(baseContent.contactEmail, BLUEPRINT_LIMITS.contactEmailMax);
    if (!BLUEPRINT_LIMITS.emailRegex.test(contactEmail)) {
      throw new Error('Invalid contact email format.');
    }
    try {
      await setDoc(ref, {
        name: clampText(baseContent.name, BLUEPRINT_LIMITS.nameMax),
        shortTitle: clampText(baseContent.shortTitle, BLUEPRINT_LIMITS.shortTitleMax),
        location: clampText(baseContent.location, BLUEPRINT_LIMITS.locationMax),
        institution: clampText(baseContent.institution, BLUEPRINT_LIMITS.institutionMax),
        contactEmail,
        aboutHeadline: clampText(baseContent.aboutHeadline, BLUEPRINT_LIMITS.aboutHeadlineMax),
        aboutBio: clampText(baseContent.aboutBio, BLUEPRINT_LIMITS.aboutBioMax),
        publicationTitle: clampText(
          baseContent.publicationTitle,
          BLUEPRINT_LIMITS.publicationTitleMax
        ),
        publicationCredit: clampText(
          baseContent.publicationCredit,
          BLUEPRINT_LIMITS.publicationCreditMax
        ),
        linkedinUrl: sanitized.linkedin,
        githubUrl: sanitized.github,
        instagramUrl: sanitized.instagram,
        updatedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  return sanitized;
}

export async function saveProjectToFirestore(
  projectId: string,
  payload: Omit<ProjectItem, 'id'> & { order: number; published: boolean }
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Admin authentication required.');
  }
  if (!BLUEPRINT_LIMITS.idRegex.test(projectId)) {
    throw new Error('Invalid project ID.');
  }

  const ref = doc(db, 'projects', projectId);
  const path = `projects/${projectId}`;
  const clean = {
    navLabel: clampText(payload.navLabel, BLUEPRINT_LIMITS.projectNavLabelMax),
    title: clampText(payload.title, BLUEPRINT_LIMITS.projectTitleMax),
    meta: clampText(payload.meta, BLUEPRINT_LIMITS.projectMetaMax),
    order: Math.max(0, Math.min(50, Math.round(payload.order))),
    published: Boolean(payload.published),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };

  let exists = false;
  try {
    exists = (await getDoc(ref)).exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (exists) {
      await updateDoc(ref, clean);
    } else {
      await setDoc(ref, { ...clean, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProjectFromFirestore(projectId: string): Promise<void> {
  if (!BLUEPRINT_LIMITS.idRegex.test(projectId)) {
    throw new Error('Invalid project ID.');
  }
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveExperienceToFirestore(
  experienceId: string,
  payload: ExperienceItem & { order: number; published: boolean }
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Admin authentication required.');
  }
  if (!BLUEPRINT_LIMITS.idRegex.test(experienceId)) {
    throw new Error('Invalid experience ID.');
  }

  const ref = doc(db, 'experiences', experienceId);
  const path = `experiences/${experienceId}`;
  const clean = {
    title: clampText(payload.title, BLUEPRINT_LIMITS.experienceTitleMax),
    organization: clampText(payload.organization, BLUEPRINT_LIMITS.experienceOrgMax),
    order: Math.max(0, Math.min(100, Math.round(payload.order))),
    published: Boolean(payload.published),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };

  let exists = false;
  try {
    exists = (await getDoc(ref)).exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (exists) {
      await updateDoc(ref, clean);
    } else {
      await setDoc(ref, { ...clean, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExperienceFromFirestore(experienceId: string): Promise<void> {
  if (!BLUEPRINT_LIMITS.idRegex.test(experienceId)) {
    throw new Error('Invalid experience ID.');
  }
  const path = `experiences/${experienceId}`;
  try {
    await deleteDoc(doc(db, 'experiences', experienceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
