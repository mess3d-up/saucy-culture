import { assertProductionDatabaseConfigured } from '../src/db/index.js';
import { createApiApp } from '../src/server/app.js';

assertProductionDatabaseConfigured();
const app = createApiApp();

export default app;
