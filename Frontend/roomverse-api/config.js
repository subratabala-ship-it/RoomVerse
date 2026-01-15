import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// This file's sole purpose is to load environment variables immediately.
// It should be the very first import in your main server file (index.js).

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

console.log('✅ Environment variables configured.');