import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const app = require('../server/app.cjs');

export default app;
