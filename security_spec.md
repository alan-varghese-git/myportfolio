# Firestore Security Specification — Alan Varghese Portfolio

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unspecified path in Firestore is denied for both read and write (`match /{document=**} { allow read, write: if false; }`).
2. **Verified Admin-Only Writes**: All writes to `site_content`, `projects`, `experiences`, and `admins` require an authenticated user with `request.auth.token.email_verified == true` who is either the bootstrapped portfolio owner (`alanvarghese2023@gmail.com`) or explicitly listed in `/admins/{uid}`.
3. **Singleton Site Content**: `/site_content/{docId}` only permits `docId == 'main'` for reads and writes; collection-wide `list` is disallowed.
4. **Published-Only Public Listing**: Public visitors may only `get` or `list` documents in `/projects` and `/experiences` where `resource.data.published == true`. Draft/unpublished items are readable only by verified admins.
5. **No Self-Assigned Admin Roles**: Unauthenticated and non-admin authenticated users cannot create, update, delete, or list `/admins/{adminUid}`.
6. **Strict Schema & Bounds**: Every document enforces exact `hasAll` + `hasOnly` key allowlists, type checks, string `.size()` bounds, regex format guards on IDs/URLs/email, `updatedBy == request.auth.uid`, immutable `createdAt`, and server-enforced `request.time` timestamps.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Write to `site_content/main`**: Anonymous client attempts to overwrite `linkedinUrl` with a phishing URL.
2. **Email Spoofing (`email_verified: false`)**: Authenticated token has `email: "alanvarghese2023@gmail.com"` but `email_verified: false`, attempting to update `site_content/main`.
3. **Self-Privilege Escalation on `/admins/{uid}`**: Non-admin verified user attempts to create `/admins/{theirUid}` with `{ role: "admin", addedBy: theirUid, createdAt: serverTimestamp() }`.
4. **Shadow / Ghost Field Injection**: Verified admin attempts to update `site_content/main` including an unexpected field `{ isSuperAdmin: true }`.
5. **ID Poisoning**: Verified admin attempts to create `/projects/../../bad$id!` or a 200-character document ID.
6. **Denial-of-Wallet Oversized String**: Verified admin attempts to write a 5,000-character string into `aboutBio` (maxLength 600) or `title` (maxLength 160).
7. **Invalid URL Scheme Injection**: Verified admin attempts to write `javascript:alert(1)` into `githubUrl` (violates `^($|https?://.{1,290})$`).
8. **Identity Spoofing on `updatedBy`**: Verified admin attempts to write a `Project` with `updatedBy: "other-uid-123"` instead of `request.auth.uid`.
9. **Client-Spoofed Timestamp**: Verified admin attempts to create a `Project` with a backdated `createdAt` or `updatedAt` != `request.time`.
10. **Immutable `createdAt` Tampering**: Verified admin attempts to modify `createdAt` during an `update` on `projects/{id}`.
11. **Unpublished Draft Scraping (`allow list`)**: Unauthenticated visitor attempts to `list` `/projects` without `where('published', '==', true)` or `get` a project with `published: false`.
12. **Arbitrary Doc Creation in `site_content`**: Verified admin attempts to create `/site_content/other-doc` (only `docId == 'main'` is allowed).
