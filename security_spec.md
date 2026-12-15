# Portfolio CMS Firestore Security Specification

## 1. Data Invariants

1. **Default-Deny Catch-All**: Any unmatched document path (including `/test/connection`) is unconditionally denied for both read and write.
2. **Admin-Only Mutations with Verified Identity**: Every create, update, and delete operation across all portfolio collections and `/admins/{adminId}` requires a verified Firebase Auth user (`request.auth != null && request.auth.token.email_verified == true`) who is either a bootstrapped admin (`jasonbarody99@gmail.com` or `maheshgiri700@gmail.com`) or listed in `/admins/$(request.auth.uid)`.
3. **Public Read Isolation**:
   - Portfolio content documents are publicly readable ONLY when `resource.data.published == true` (never a blanket unguarded `allow list` or `allow read`).
   - `/portfolio/{sectionId}` supports `get` only on `'profile'` (never `list`).
   - `/admins/{adminId}` contains private account emails and is strictly isolated to `request.auth.uid == adminId` (for `get`) or verified admins (`isAdmin()`). Unauthenticated users and non-admin users cannot read or list `/admins`.
4. **Immutable Audit Fields & Server Timestamps**:
   - `createdAt` must equal `request.time` on `create` and remain strictly equal to `resource.data.createdAt` on `update`.
   - `updatedAt` must equal `request.time` on every `create` and `update`.
   - `updatedBy` (or `addedBy` on `/admins`) must equal `request.auth.uid` on every write.
5. **Strict Key Allowlisting & Volumetric Bounds**:
   - Every entity validator enforces `keys().hasAll([...]) && keys().hasOnly([...])` to block shadow/ghost fields.
   - Every string field enforces strict `.size()` bounds matching `firebase-blueprint.json` verbatim.
   - Every array field enforces `.size() <= MAX` and validates element types when non-empty.
   - Every document ID path variable is validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on `get`, `create`, `update`, and `delete`.
6. **Self-Lockout Prevention**: An admin cannot delete their own `/admins/{adminId}` record (`adminId != request.auth.uid`), and non-admins can never create or promote themselves into `/admins`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Context | Expected Result |
|---|---------------|-------------|-----------------------------|-----------------|
| 1 | Unauthenticated Portfolio Defacement | `/portfolio/profile` (`update`) | `auth: null`, `{ name: "Hacked" }` | `PERMISSION_DENIED` |
| 2 | Non-Admin Authenticated Write | `/portfolioApps/zencabs` (`create`) | `auth: { uid: "random1", email: "stranger@example.com", email_verified: true }` | `PERMISSION_DENIED` |
| 3 | Unverified Admin Email Spoof | `/portfolio/profile` (`update`) | `auth: { uid: "spoof", email: "jasonbarody99@gmail.com", email_verified: false }` | `PERMISSION_DENIED` |
| 4 | Self-Privilege Escalation into `/admins` | `/admins/attackerUid` (`create`) | `auth: { uid: "attackerUid", email_verified: true }`, `{ uid: "attackerUid", role: "admin", ... }` | `PERMISSION_DENIED` |
| 5 | Shadow / Ghost Field Injection | `/portfolioApps/new-app` (`create`) | Admin auth + valid fields + `{ isVerified: true, extraSecret: "x" }` | `PERMISSION_DENIED` |
| 6 | Identity Spoofing (`updatedBy` forgery) | `/portfolioDomains/iot` (`update`) | Admin auth (`uid: "admin1"`) + `{ updatedBy: "otherAdminUid" }` | `PERMISSION_DENIED` |
| 7 | Client Timestamp Tampering | `/portfolioExperience/toxsl` (`create`) | Admin auth + `{ createdAt: "2020-01-01T00:00:00Z", updatedAt: "2020-01-01T00:00:00Z" }` | `PERMISSION_DENIED` |
| 8 | Immutable `createdAt` Mutation | `/portfolioSkillGroups/ios` (`update`) | Admin auth + changing `createdAt` to `request.time` on an existing doc | `PERMISSION_DENIED` |
| 9 | Resource / ID Poisoning (1.5KB ID or invalid chars) | `/portfolioApps/a..b$bad` (`create`) | Admin auth + doc ID failing `^[a-zA-Z0-9_\-]+$` or >128 chars | `PERMISSION_DENIED` |
| 10 | Value Poisoning (Oversized String / Base64 Blob) | `/portfolio/profile` (`update`) | Admin auth + `{ profilePhotoUrl: "data:image/png;base64," + "A".repeat(2000) }` (>400 chars) | `PERMISSION_DENIED` |
| 11 | Array Overflow / Type Poisoning | `/portfolioSkillGroups/ios` (`update`) | Admin auth + `{ skills: [123, 456] }` or 31 skills (>30 max) | `PERMISSION_DENIED` |
| 12 | Admin PII Scraping / Blanket Read | `/admins/otherAdminUid` (`get` or `list`) | Authenticated non-admin (`uid: "visitor1"`) reading `/admins` | `PERMISSION_DENIED` |
