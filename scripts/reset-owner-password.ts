import { closeDatabase, database, transaction } from '../server/database.ts';
import { hashPassword, verifyPassword } from '../server/auth.ts';

const args=process.argv.slice(2);
if(args.some(arg=>arg!=='--apply')||args.length>1)throw new Error('Usage: node --env-file-if-exists=.env scripts/reset-owner-password.ts [--apply]');
const password=process.env.OWNER_PASSWORD;
if(!password||password.length<16)throw new Error('Set OWNER_PASSWORD to at least 16 characters before running this command.');
try{
 if(!args.includes('--apply')){
  const owners=(await database().query('SELECT id,password_hash FROM structor.owners')).rows;
  if(owners.length!==1)throw new Error('Expected exactly one existing workspace owner. No changes were made.');
  console.log(JSON.stringify({mode:'check-only',configuredPasswordMatchesStoredOwner:await verifyPassword(password,owners[0].password_hash),applyCommand:'node --env-file-if-exists=.env scripts/reset-owner-password.ts --apply',effect:'Replace the existing owner password with OWNER_PASSWORD and revoke its sessions. Preserve owner identity, projects and history.'}));
 }else{
  await transaction(async client=>{
   const owners=(await client.query('SELECT id FROM structor.owners FOR UPDATE')).rows;
   if(owners.length!==1)throw new Error('Expected exactly one existing workspace owner. No changes were made.');
   const id=owners[0].id;
   await client.query('UPDATE structor.owners SET password_hash=$1 WHERE id=$2',[await hashPassword(password),id]);
   await client.query('DELETE FROM structor.sessions WHERE owner_id=$1',[id]);
   await client.query('INSERT INTO structor.audit(id,project_id,owner_id,action,detail) SELECT gen_random_uuid(),id,owner_id,$2,$3 FROM structor.projects WHERE owner_id=$1',[id,'owner_password_reset',{source:'local-owner-password-command',sessionsRevoked:true}]);
  });
  console.log('Workspace password reset to OWNER_PASSWORD. Existing owner sessions revoked. Projects and history preserved.');
 }
}catch(error){console.error(error instanceof Error&&/Expected exactly|Set OWNER_PASSWORD/.test(error.message)?error.message:'The password operation could not finish. No credentials are included in this output.');process.exitCode=1;}
finally{await closeDatabase();}
