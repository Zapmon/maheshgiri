# Mahesh Giri — Senior iOS & Flutter Developer Portfolio

Static React + Vite + Tailwind portfolio ready for one-click GitHub Pages deployment.

## Customize Before Publishing

All personal links, contact details, experience entries, case studies, and skills live in one file:

- Edit `src/data/profile.ts` to update your real email, phone number, GitHub URL, LinkedIn URL, or App Store links.
- Replace the PDF inside `public/assets/aistudio/` (and update `resumeRelativePath` in `src/data/profile.ts`) whenever you update your resume.

## Deploy to GitHub Pages (Public Link)

1. Push this project to a GitHub repository (branch `main`).
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push any commit to `main` (or run the **Deploy Portfolio to GitHub Pages** workflow manually from the **Actions** tab).
5. Your public portfolio link (`https://<your-username>.github.io/<repo-name>/`) will be live automatically.

## Local Development

```bash
npm install
npm run dev
npm run build
```
