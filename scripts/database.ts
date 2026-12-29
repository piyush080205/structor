import { closeDatabase, database, migrate } from '../server/database.ts';
try {
 if(process.argv.includes('--migrate')){await migrate();console.log('Database connected. Structor migrations applied.');}
 else {await database().query('SELECT 1');console.log('Database connection verified.');}
} catch(error){
 const code=(error as {code?:string}).code;
 console.error(code?`Database setup failed (${code}). Check the Supabase connection URI, password, network and TLS certificate.`:'Database setup failed. Set a valid server-only DATABASE_URL in .env.');process.exitCode=1;
} finally {await closeDatabase();}
