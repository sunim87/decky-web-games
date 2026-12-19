const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function setup({gamepad=true, existing=false, controllers=[{eControllerType:4,nControllerIndex:15}], failedIndex, configurator=[], observed, discoveryThrows=false, storeThrows=false, artworkFails=false, startId=0x80000001, mouseConfig}={}) {
  const calls = [];
  const apps = new Map();
  let nextId = startId;
  const ids = {pokebonk:0x80000001,azeroth:0x80000002,d2:0x80000003,braveleague:0x80000004};
  const names = {pokebonk:'Pokebonk Online',azeroth:'Azeroth Survivors',d2:'D2 Survivors',braveleague:'Pokemon Brave League',shinhero:'신영걸전'};
  if(existing) for (const id of [ids.azeroth,ids.d2]) apps.set(id, {is_running:false});
  const api = {
    prepare_install: async (account,game) => {calls.push(['prepare',game]);return {ok:true,name:names[game],existing:existing?ids[game]:undefined,home:'"/home/deck"',options:game==='d2'?'':game,icon:`/${game}/icon.png`,config:'template://gamepad',controls:game==='braveleague'?'touch':undefined,exe:game==='braveleague'?'/usr/bin/python3':game==='d2'?'/d2/native/launch.sh':undefined};},
    finish_install: async (...args) => {calls.push(['finish',...args]);return {ok:true};},
    prepare_remove: async (account,game) => ({ok:true,appid:ids[game]}),
    finish_remove: async (...args) => {calls.push(['clean',...args]);return {ok:true};},
    get_artwork: async (role,game) => {calls.push(['art',role,game]);return {ok:true,assets:[{type:{capsule:0,hero:1,logo:2,wide:3}[role],data:game+role}]};},
    verify_artwork: async (...args) => {calls.push(['verify',...args]);return artworkFails?{ok:false,error:'artwork failed'}:{ok:true};},
  };
  const SteamClient = {
    Apps: new Proxy({}, {get:(_,method) => (...args) => {
      calls.push([method,...args]);
      if(method==='AddShortcut'){const id=nextId++;apps.set(id,{is_running:false});return Promise.resolve(id);}
      if(method==='RemoveShortcut')apps.delete(args[0]);
      return Promise.resolve();
    }}),
    Input: {
      SetSelectedConfigForApp: async (...args)=>calls.push(['config',...args]),
      GetConfigForAppAndController: async (id,index)=>{calls.push(['verifyConfig',id,index]);return mouseConfig ?? {bUsesGamepad:gamepad&&index!==failedIndex,bUsesKeyboard:!gamepad||index===failedIndex,bUsesMouse:false};},
    },
  };
  if(observed!==undefined || discoveryThrows) SteamClient.Input.RegisterForControllerListChanges=callback=>{calls.push(['subscribe']);if(discoveryThrows)throw Error('unavailable');callback(observed);return {unregister:()=>calls.push(['unsubscribe'])};};
  const source=fs.readFileSync('src/index.tsx','utf8')+'\nexport const testAPI = {installGame,removeGame};';
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText;
  const context={exports:{},SteamClient,App:{m_CurrentUser:{strSteamID:'76561197960265851'}},
    appStore:{GetAppOverviewByAppID:id=>apps.get(id)},ControllerStore:{GetControllers:()=>{if(storeThrows)throw Error('store unavailable');return controllers;}},controllerConfiguratorStore:{m_controllerList:configurator},Map,
    setTimeout:fn=>{fn();return 0;},clearTimeout:()=>{},
    require:name=>name==='@decky/api'?{callable:key=>api[key],definePlugin:fn=>fn,toaster:{toast(){}}}:{}
  };
  vm.runInNewContext(code,context);
  return {...context.exports.testAPI,calls,apps};
}

(async()=>{
  const deck={eControllerType:4,nControllerIndex:6};
  const xbox={eControllerType:32,nControllerIndex:1};
  const mouseConfig={bUsesKeyboard:true,bUsesMouse:true,bRightTrackpadMouse:true,bSelected:true,bConfigurationEnabled:true};
  const hero=setup({controllers:[xbox,deck,deck],mouseConfig});
  assert.match(await hero.installGame('shinhero',()=>{}),/오른쪽 트랙패드/);
  assert.deepEqual(hero.calls.filter(c=>c[0]==='config'),[['config',0x80000001,6,'template://controller_neptune_mouse.vdf',false,0]]);
  assert.ok(hero.calls.some(c=>c[0]==='SpecifyCompatTool'&&c[2]==='proton_experimental'));
  const noDeck=setup({controllers:[xbox]});
  assert.match(await noDeck.installGame('shinhero',()=>{}),/Check the mouse layout/);
  assert.ok(!noDeck.calls.some(c=>c[0]==='config'));
  const noPad=setup({mouseConfig:{...mouseConfig,bRightTrackpadMouse:false}});
  assert.match(await noPad.installGame('shinhero',()=>{}),/Check the mouse layout/);
  assert.equal(noPad.apps.size,1);
  console.log('PASS: Shin Hero uses Mouse Only on the Steam Deck, checks the right trackpad and preserves external layouts');
  const touch=setup({controllers:[],storeThrows:true,startId:0x80000004});
  assert.match(await touch.installGame('braveleague',()=>{}),/touch controls/);
  assert.equal(touch.calls.filter(c=>c[0]==='config'||c[0]==='subscribe').length,0);
  assert.equal(touch.calls.filter(c=>c[0]==='art').length,4);
  assert.equal(touch.calls.find(c=>c[0]==='SetShortcutExe')[2],'/usr/bin/python3');
  await touch.removeGame('braveleague',()=>{});
  assert.equal(touch.apps.size,0);
  console.log('PASS: touch-only game installs artwork and uninstalls without controller discovery');
  const both=setup();
  await both.installGame('pokebonk',()=>{});
  await both.installGame('azeroth',()=>{});
  assert.deepEqual(both.calls.filter(c=>c[0]==='AddShortcut').map(c=>c[1]),['Pokebonk Online','Azeroth Survivors']);
  assert.deepEqual(both.calls.filter(c=>c[0]==='art').map(c=>c[2]),['pokebonk','pokebonk','pokebonk','pokebonk','azeroth','azeroth','azeroth','azeroth']);
  assert.ok(both.calls.filter(c=>c[0]==='SetCustomArtworkForApp').every(c=>c[4]!==4));
  assert.ok(both.calls.filter(c=>c[0]==='config').every(c=>c.length===6&&c[2]===15&&c[5]===0));
  await both.removeGame('azeroth',()=>{});
  assert.ok(both.apps.has(0x80000001));
  assert.ok(!both.apps.has(0x80000002));
  assert.equal(both.calls.filter(c=>c[0]==='clean').at(-1)[3],'azeroth');
  console.log('PASS: two installs, game-specific artwork, native template, isolated uninstall');

  const three=setup();
  for(const game of ['pokebonk','azeroth','d2']) await three.installGame(game,()=>{});
  assert.deepEqual(three.calls.filter(c=>c[0]==='AddShortcut').map(c=>c[1]),['Pokebonk Online','Azeroth Survivors','D2 Survivors']);
  assert.deepEqual(three.calls.filter(c=>c[0]==='art'&&c[2]==='d2').map(c=>c[1]),['capsule','hero','logo','wide']);
  await three.removeGame('d2',()=>{});
  assert.ok(three.apps.has(0x80000001)&&three.apps.has(0x80000002));
  assert.ok(!three.apps.has(0x80000003));
  console.log('PASS: D2 install/artwork/uninstall preserves both existing games');

  const migration=setup({existing:true});
  const messages=[];
  await migration.installGame('d2',message=>messages.push(message));
  assert.match(messages[0],/Linux/);
  assert.ok(!migration.calls.some(c=>c[0]==='AddShortcut'));
  assert.deepEqual(migration.calls.find(c=>c[0]==='SetShortcutExe'),['SetShortcutExe',0x80000003,'/d2/native/launch.sh']);
  assert.deepEqual(migration.calls.find(c=>c[0]==='SetShortcutLaunchOptions'),['SetShortcutLaunchOptions',0x80000003,'']);
  assert.match(await migration.removeGame('d2',()=>{}),/Save data kept/);
  console.log('PASS: D2 web shortcut upgraded in place to the Linux launcher');

  const failure=setup({artworkFails:true});
  await assert.rejects(()=>failure.installGame('azeroth',()=>{}));
  assert.equal(failure.apps.size,0);
  assert.equal(failure.calls.filter(c=>c[0]==='clean').at(-1)[3],'azeroth');
  console.log('PASS: failed artwork install rolls back its shortcut and manifest');

  const repair=setup({artworkFails:true,existing:true});
  await assert.rejects(()=>repair.installGame('azeroth',()=>{}));
  assert.ok(repair.apps.has(0x80000002));
  assert.equal(repair.calls.filter(c=>c[0]==='RemoveShortcut').length,0);
  console.log('PASS: failed repair preserves the existing game');

  for(const [type,template] of [[4,'neptune'],[30,'generic'],[31,'xbox360'],[32,'xboxone'],[45,'ps5'],[46,'xboxone'],[48,'ps5']]) {
    const handheld=setup({controllers:[{eControllerType:type,nControllerIndex:7}]});
    for(const game of ['pokebonk','azeroth','d2']) await handheld.installGame(game,()=>{});
    const configs=handheld.calls.filter(c=>c[0]==='config');
    assert.equal(configs.length,3);
    assert.ok(configs.every(c=>c[2]===7&&c[3]===`template://controller_${template}_gamepad_joystick.vdf`&&c[4]===false&&c[5]===0));
    assert.ok(handheld.calls.filter(c=>c[0]==='verifyConfig').every(c=>c[2]===7));
  }
  console.log('PASS: Steam Deck, Xbox, generic, DualSense and Edge/Elite handheld modes for all three games');

  const multiple=setup({controllers:[{eControllerType:400,nControllerIndex:1},{eControllerType:800,nControllerIndex:2},{eControllerType:32,nControllerIndex:3},{eControllerType:45,nControllerIndex:8},{eControllerType:32,nControllerIndex:3}]});
  await multiple.installGame('d2',()=>{});
  assert.deepEqual(multiple.calls.filter(c=>c[0]==='config').map(c=>c[2]),[3,8]);
  console.log('PASS: configures each connected gamepad, excluding keyboard/mouse and duplicate indices');

  for(const controllers of [[],[{eControllerType:400,nControllerIndex:1}],[{eControllerType:32,nControllerIndex:undefined}],[{eControllerType:32,nControllerIndex:-1}],[{eControllerType:32,nControllerIndex:16}]]) {
    const missing=setup({controllers});
    assert.match(await missing.installGame('d2',()=>{}),/자동 설정 미확인/);
    assert.equal(missing.apps.size,1);
    assert.equal(missing.calls.filter(c=>c[0]==='config').length,0);
  }
  const mixedFailure=setup({controllers:[{eControllerType:32,nControllerIndex:3},{eControllerType:45,nControllerIndex:8}],failedIndex:8});
  assert.match(await mixedFailure.installGame('d2',()=>{}),/자동 설정 미확인/);
  assert.equal(mixedFailure.apps.size,1);
  console.log('PASS: unavailable/unverified controllers preserve installation with an explicit warning');

  for(const options of [
    {controllers:[{eControllerType:0,nControllerIndex:'7'}]},
    {controllers:[{eControllerType:49,nControllerIndex:7}]},
    {controllers:{7:{controller_type:'32',controller_index:'7'}}},
    {controllers:[],configurator:new Map([[7,{nControllerType:45,unControllerIndex:7}]])},
    {controllers:[],observed:{controllers:[{controller_type:32,controller_index:7}]}},
    {storeThrows:true,observed:[{eControllerType:48,nControllerIndex:7}]},
  ]) {
    const fallback=setup(options);
    assert.match(await fallback.installGame('d2',()=>{}),/Launch from your library/);
    assert.equal(fallback.calls.find(c=>c[0]==='config')[2],7);
    if(options.observed)assert.equal(fallback.calls.filter(c=>c[0]==='unsubscribe').length,1);
  }
  for(const options of [{controllers:[],observed:[]},{controllers:[],discoveryThrows:true}]) {
    const unavailable=setup(options);
    assert.match(await unavailable.installGame('d2',()=>{}),/자동 설정 미확인/);
    assert.equal(unavailable.apps.size,1);
    if(options.observed)assert.equal(unavailable.calls.filter(c=>c[0]==='unsubscribe').length,1);
  }
  console.log('PASS: unknown gamepad types, numeric strings, object/Map stores, native discovery and discovery timeout/error');
})();
