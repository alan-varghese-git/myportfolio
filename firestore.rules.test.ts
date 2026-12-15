/**
 * Payload-First Security Test Specification for firestore.rules.
 * Covers all 12 adversarial "Dirty Dozen" payloads from security_spec.md.
 * Run against the Firebase Emulator Suite with @firebase/rules-unit-testing if needed.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

const VALID_ADMIN = {
  uid: 'admin-uid-1',
  email: 'alanvarghese2023@gmail.com',
  email_verified: true,
};

const SPOOFED_ADMIN = {
  uid: 'spoof-uid-1',
  email: 'alanvarghese2023@gmail.com',
  email_verified: false,
};

const RANDOM_USER = {
  uid: 'visitor-uid-2',
  email: 'visitor@example.com',
  email_verified: true,
};

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated write to site_content/main',
    operation: 'update',
    path: '/site_content/main',
    auth: null,
    payload: { linkedinUrl: 'https://evil.example' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email spoofing bootstrap admin',
    operation: 'update',
    path: '/site_content/main',
    auth: SPOOFED_ADMIN,
    payload: { linkedinUrl: 'https://linkedin.com/in/spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-privilege escalation into admins collection',
    operation: 'create',
    path: '/admins/visitor-uid-2',
    auth: RANDOM_USER,
    payload: { role: 'admin', addedBy: 'visitor-uid-2', createdAt: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field injection on site_content/main',
    operation: 'update',
    path: '/site_content/main',
    auth: VALID_ADMIN,
    payload: { githubUrl: 'https://github.com/alan', isSuperAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Document ID poisoning with invalid characters',
    operation: 'create',
    path: '/projects/bad$id!name',
    auth: VALID_ADMIN,
    payload: {
      navLabel: 'Bad',
      title: 'Bad Project',
      meta: 'Project',
      order: 1,
      published: true,
      updatedBy: 'admin-uid-1',
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Oversized string payload (Denial of Wallet)',
    operation: 'update',
    path: '/site_content/main',
    auth: VALID_ADMIN,
    payload: { aboutBio: 'A'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Invalid javascript: URL scheme in githubUrl',
    operation: 'update',
    path: '/site_content/main',
    auth: VALID_ADMIN,
    payload: { githubUrl: 'javascript:alert(1)' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Identity spoofing via mismatched updatedBy UID',
    operation: 'create',
    path: '/projects/proj-spoof',
    auth: VALID_ADMIN,
    payload: {
      navLabel: 'Test',
      title: 'Test Project',
      meta: 'Project',
      order: 1,
      published: true,
      updatedBy: 'someone-else',
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-spoofed createdAt timestamp',
    operation: 'create',
    path: '/projects/proj-backdate',
    auth: VALID_ADMIN,
    payload: {
      navLabel: 'Test',
      title: 'Test Project',
      meta: 'Project',
      order: 1,
      published: true,
      updatedBy: 'admin-uid-1',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: 'SERVER_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable createdAt mutation during update',
    operation: 'update',
    path: '/projects/work-attendance',
    auth: VALID_ADMIN,
    payload: { createdAt: 'SERVER_TIME', updatedAt: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unauthenticated read of unpublished draft project',
    operation: 'get',
    path: '/projects/unpublished-draft',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Creating non-singleton document inside site_content',
    operation: 'create',
    path: '/site_content/arbitrary-doc',
    auth: VALID_ADMIN,
    payload: { name: 'Injected' },
    expected: 'PERMISSION_DENIED',
  },
];
