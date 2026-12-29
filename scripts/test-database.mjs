import { spawnSync } from 'node:child_process';
const result=spawnSync(process.execPath,['--env-file-if-exists=.env','--test','tests/persistence.integration.test.ts'],{stdio:'inherit',env:{...process.env,RUN_DATABASE_TESTS:'1'},windowsHide:true});
process.exitCode=result.status??1;
