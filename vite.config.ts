/// <reference types="vitest/config" />
import { defineConfig } from 'vite'

export default defineConfig({
  // Binary game data (e.g. the prepared hand model) is an asset, not code.
  assetsInclude: ['**/*.bin'],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    alias: {
      // three-bvh-csg has no `exports`; Node would load its UMD/CJS build (and CJS three).
      'three-bvh-csg': new URL('./node_modules/three-bvh-csg/src/index.js', import.meta.url).pathname,
    },
  },
})
