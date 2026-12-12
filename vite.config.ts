import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  // The build is a self-contained index.html that runs from a double-click, with no server,
  // and components.js beside it (copied from public/), which users can edit.
  base: './',
  plugins: [react(), viteSingleFile()],
  // The tests need the component list too.
  test: { environment: 'node', setupFiles: ['./public/components.js'] },
});
