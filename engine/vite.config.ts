import { defineConfig } from 'vite';
import mcVite from '@motion-canvas/vite-plugin';
import ffmpeg from '@motion-canvas/ffmpeg';

export default defineConfig({
  publicDir: 'public',
  plugins: [mcVite(), ffmpeg()],
});
