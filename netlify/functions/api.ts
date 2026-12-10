import serverless from 'serverless-http';
import { app } from '../../src/serverApp.ts';

export const handler = serverless(app);
