import { migrateDemo } from '../server/demo/store.js';
if (process.env.VERCEL && !process.env.HOC_DEMO_DATABASE_URL) throw new Error('A separate demo database is required.');
if (!process.env.HOC_DEMO_ADMIN_PASSWORD || process.env.HOC_DEMO_ADMIN_PASSWORD.length < 12) throw new Error('Set a private HOC_DEMO_ADMIN_PASSWORD of at least 12 characters.');
await migrateDemo();
console.log('Fictional demo schema and provider accounts are ready. Existing records were preserved. Private credentials were not printed.');
