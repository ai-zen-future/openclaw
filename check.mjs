import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const key = 'agents.defaults.sessionStore.agentId';
const warnings = JSON.parse(readFileSync('warnings.json','utf8'));
for (const [revision, shell] of [['before','cmd'],['after','cmd'],['after','pwsh'],['after','bash']]) {
  const warning = warnings[revision];
  console.log(revision, shell, warning);
  const command = warning.match(/To restore this value, run "(.+)"\.$/)[1];
  assert.match(command, /^openclaw config set agents\.defaults\.sessionStore\.agentId (?:'"123"' --strict-json|"'123'")$/);
  const cwd = mkdtempSync(join(tmpdir(),'owner-'));
  const config = join(cwd,'openclaw.json');
  const entries = {'123':{}};
  const initial = JSON.stringify({agents:{entries}});
  writeFileSync(config,initial);
  writeFileSync(config+'.bak',JSON.stringify({agents:{entries,defaults:{sessionStore:{agentId:'123'}}}}));
  const env = {...process.env,OPENCLAW_HOME:cwd,OPENCLAW_STATE_DIR:cwd,OPENCLAW_CONFIG_PATH:config,NO_COLOR:'1'};
  const options = {cwd,env,encoding:'utf8',timeout:90000};
  function run(line) {
    if (shell === 'cmd') {
      return spawnSync('cmd.exe',['/d','/s','/c','"'+line+'"'],{...options,windowsVerbatimArguments:true});
    }
    if (shell === 'pwsh') {
      writeFileSync(join(cwd,'test.ps1'),line+'\nexit $LASTEXITCODE\n');
      return spawnSync('pwsh.exe',['-NoProfile','-NonInteractive','-File','test.ps1'],options);
    }
    return spawnSync(join(process.env.ProgramFiles,'Git','bin','bash.exe'),['--noprofile','--norc','-c',line],options);
  }
  const set = run(command);
  if (set.error) throw set.error;
  console.log('set exit',set.status,set.stdout,set.stderr);
  if (revision==='before') {
    assert.equal(set.status,1);
    assert.match(set.stderr+set.stdout,/Could not parse .* as JSON for --strict-json/);
    assert.equal(readFileSync(config,'utf8'),initial);
    console.log('Original config unchanged');
    continue;
  }
  assert.equal(set.status,0);
  const get = run('openclaw config get '+key+' --json');
  if (get.error) throw get.error;
  console.log('get exit',get.status,get.stdout,get.stderr);
  assert.equal(get.status,0);
  assert.equal(JSON.parse(get.stdout),'123');
  assert.equal(JSON.parse(readFileSync(config,'utf8')).agents.defaults.sessionStore.agentId,'123');
  console.log(shell,'verified string in config and CLI output');
}
