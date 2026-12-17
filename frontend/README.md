# jojo website

Landing page for jojo, with install steps for Windows and Ubuntu. React, Vite and Tailwind CSS, with the tabs and copy button from [Watermelon UI](https://ui.watermelon.sh).

```bash
cd frontend
npm install
npm run dev      # http://localhost:5210
npm run build    # output in frontend/dist
```

- The avatar, its animations and the reminder texts come straight from the app in `../src`, so the build needs the whole repository.
- Her walk is the exception: the one bundled in `character.glb` barely lifts the feet, so `scripts/copy-model.mjs` swaps in Casual Boy's walk, retargeted to her skeleton (`scripts/girl-walk.json`).
- For a new release, update the version and file names in `src/links.ts` and the file sizes in `src/components/Install.tsx`.
- `public/poses` and `public/avatars` are stills of the app's avatars, and `public/screens` holds copies of `../docs/screenshots`. Refresh them when the app's look changes. The hero shows a still instead of the 3D avatar when the visitor prefers reduced motion or has no WebGL.
- To add another Watermelon UI component: `npx shadcn@latest add @watermelon/<name>`.
