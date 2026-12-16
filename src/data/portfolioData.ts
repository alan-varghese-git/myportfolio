export type SceneShapeType =
  | 'letter'
  | 'portrait'
  | 'code'
  | 'scan'
  | 'bolt'
  | 'folder'
  | 'qr'
  | 'grid'
  | 'book'
  | 'sphere';

export interface SceneConfig {
  id: string;
  shape: SceneShapeType;
  colorDark: string;
  colorLight: string;
  bandColorsDark?: [string, string, string, string];
  bandColorsLight?: [string, string, string, string];
  k: number;
  kMobile?: number;
  oy?: number;
  oyMobile?: number;
  alpha?: number;
  wide?: boolean;
}

export type SkillGlyphKind = 'text' | 'git' | 'terminal' | 'antigravity';

export interface SkillItem {
  id: string;
  label: string;
  kind: SkillGlyphKind;
  text?: string;
  colorDark: string;
  colorLight: string;
}

export interface ProjectItem {
  id: string;
  navLabel: string;
  title: string;
  meta: string;
}

export interface ExperienceItem {
  title: string;
  organization: string;
}

export interface SocialLinks {
  instagram: string;
  linkedin: string;
  github: string;
}

export const PROFILE = {
  name: 'Alan Varghese',
  shortTitle: 'BTech CSE student',
  location: 'Kerala, India',
  institution: 'Vidya Academy',
  email: 'alanvarghese2021@gmail.com',
  aboutHeadline: 'BTech CSE student, Kerala.',
  aboutBio:
    'Studying at Vidya Academy. I build with Python, Java and C++, and I like problems that end up as something you can run.',
  portraitUrl: `${import.meta.env.BASE_URL}assets/alan-portrait.jpg`,
  logoUrl: `${import.meta.env.BASE_URL}assets/aistudio/image_94276174.png`,
};

export const SCENES: SceneConfig[] = [
  {
    id: 'home',
    shape: 'letter',
    colorDark: '#ff1e2d',
    colorLight: '#d61120',
    bandColorsDark: ['#ff1e2d', '#a2a8b3', '#a80d18', '#f2f4f8'],
    bandColorsLight: ['#d61120', '#434852', '#870912', '#17191e'],
    k: 0.31,
    kMobile: 0.36,
  },
  {
    id: 'about',
    shape: 'portrait',
    colorDark: '#9ec1ff',
    colorLight: '#2857b0',
    k: 0.4,
    oy: 0,
    oyMobile: 0,
  },
  {
    id: 'skills',
    shape: 'code',
    colorDark: '#4f9bff',
    colorLight: '#1e5ec9',
    k: 0.34,
    oy: -0.22,
    oyMobile: -0.36,
    alpha: 0.75,
  },
  {
    id: 'work-attendance',
    shape: 'scan',
    colorDark: '#3ddc84',
    colorLight: '#148247',
    k: 0.4,
    oy: 0,
    oyMobile: 0,
  },
  {
    id: 'work-theft',
    shape: 'bolt',
    colorDark: '#ffd84a',
    colorLight: '#b37e00',
    k: 0.42,
    oy: 0,
    oyMobile: 0,
  },
  {
    id: 'work-nexdrop',
    shape: 'folder',
    colorDark: '#b794ff',
    colorLight: '#693ec2',
    k: 0.4,
    oy: 0,
    oyMobile: 0,
  },
  {
    id: 'work-nexqr',
    shape: 'qr',
    colorDark: '#ff8a65',
    colorLight: '#c44b24',
    k: 0.4,
    oy: 0,
    oyMobile: 0,
  },
  {
    id: 'experience',
    shape: 'grid',
    colorDark: '#5eead4',
    colorLight: '#0d7e70',
    k: 0.52,
    oy: 0.28,
    alpha: 0.62,
    wide: true,
    kMobile: 0.34,
    oyMobile: 0.56,
  },
  {
    id: 'publication',
    shape: 'book',
    colorDark: '#f9a8d4',
    colorLight: '#b33478',
    k: 0.42,
    oy: 0,
    oyMobile: 0,
  },
  {
    id: 'contact',
    shape: 'sphere',
    colorDark: '#7dd3a0',
    colorLight: '#1c7849',
    k: 0.3,
    oy: 0,
    oyMobile: 0,
  },
];

export const SKILLS: SkillItem[] = [
  { id: 'python', label: 'Python', kind: 'text', text: 'Py', colorDark: '#ffd84a', colorLight: '#a67300' },
  { id: 'github', label: 'GitHub', kind: 'git', colorDark: '#eeeeee', colorLight: '#222222' },
  { id: 'java', label: 'Java', kind: 'text', text: 'Jv', colorDark: '#ff9f5a', colorLight: '#bd5210' },
  { id: 'cpp', label: 'C++', kind: 'text', text: 'C++', colorDark: '#5aa7ff', colorLight: '#1a5ec9' },
  { id: 'nodejs', label: 'Node.js', kind: 'text', text: 'JS', colorDark: '#7ddc5a', colorLight: '#2b7d16' },
  { id: 'ios', label: 'iOS', kind: 'text', text: 'iOS', colorDark: '#d8d8d8', colorLight: '#2c2c2c' },
  { id: 'linux', label: 'Linux (Kali, Ubuntu)', kind: 'terminal', colorDark: '#5eead4', colorLight: '#0c7c6f' },
  { id: 'antigravity', label: 'Antigravity', kind: 'antigravity', colorDark: '#b794ff', colorLight: '#683dc2' },
  { id: 'windows', label: 'Windows', kind: 'text', text: 'Win', colorDark: '#6cc4ff', colorLight: '#1767a8' },
];

export const PROJECTS: ProjectItem[] = [
  {
    id: 'work-attendance',
    navLabel: 'Attendance AI',
    title: 'Smart AI Based Attendance Monitoring System Using YOLOv26',
    meta: 'Project',
  },
  {
    id: 'work-theft',
    navLabel: 'Theft detection',
    title: 'Electricity Theft and Overuse Detection Using Generative AI',
    meta: 'Project',
  },
  {
    id: 'work-nexdrop',
    navLabel: 'NexDrop',
    title: 'NexDrop',
    meta: 'Project',
  },
  {
    id: 'work-nexqr',
    navLabel: 'Nex QR',
    title: 'Nex QR',
    meta: 'Project',
  },
];

export const EXPERIENCES: ExperienceItem[] = [
  { title: 'Software Testing Internship', organization: 'Stackup Learning Hub' },
  { title: 'IoT Internship', organization: 'Srishti Innovative Educational Services' },
  { title: 'Industrial Visit', organization: 'Srishti Innovative Educational Services' },
  { title: 'Roboworx Workshop', organization: 'Robotics workshop, Srishti Campus' },
  { title: 'Vidya Hackathon', organization: '2-day offline hackathon participant' },
  { title: 'Virtual Lab Workshop', organization: 'Online workshop participant' },
];

export const PUBLICATION = {
  title: 'Smart AI Based Attendance Monitoring System Using YOLOv26',
  credit: 'Developer. Co-developers: Devadath A S, Arjun Krishna A J, Ardra C S',
};

export const DEFAULT_SOCIAL_LINKS: SocialLinks = {
  instagram: '',
  linkedin: '',
  github: 'https://github.com/alan-varghese-git',
};
