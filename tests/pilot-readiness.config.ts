import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
export default defineConfig({
  testDir: '.', testMatch: ['pilot-readiness.spec.ts', 'news-wheel.spec.ts', 'person1-ui.spec.ts'],
  workers: 1, timeout: 120000, expect: {timeout:15000}, reporter: 'list', outputDir: '/tmp/bridgingminds-pilot-browser-results',
  use: { baseURL: 'http://localhost:3002', channel: 'chrome', viewport: {width:390,height:844},
    trace:'retain-on-failure', screenshot:'only-on-failure' },
  webServer: { command:'node tests/pilot-readiness-server.mjs', cwd:resolve(__dirname,'..'),
    url:'http://localhost:3002/api/health', reuseExistingServer:false, timeout:30000,
    gracefulShutdown:{signal:'SIGTERM',timeout:5000}, env:{NODE_ENV:'test',EXPO_NO_DOTENV:'1',
      OPENAI_API_KEY:'',INWORLD_API_KEY:'',INWORLD_READING_API_KEY:'',POSTGRES_URL:'',
      EXPO_PUBLIC_API_URL:'',ALLOWED_ORIGINS:'http://localhost:3002'} }
});
