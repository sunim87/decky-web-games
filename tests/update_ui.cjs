const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');

function view(check,download,openUpdates=true){
 const state=[];let index=0;
 const hook=initial=>{const n=index++;if(!(n in state))state[n]=initial;return [state[n],value=>{state[n]=typeof value==='function'?value(state[n]):value;}];};
 const node=(type,props)=>({type,props:props||{}});
 const react={Fragment:'Fragment',useState:hook,useRef:value=>hook({current:value})[0]};
 const api={check_update:check,download_update:download};
 const code=ts.transpileModule(fs.readFileSync('src/index.tsx','utf8')+'\nexport const testView=Content;',
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const context={exports:{},require:name=>{
  if(name==='react')return react;
  if(name==='react/jsx-runtime')return {jsx:node,jsxs:node,Fragment:'Fragment'};
  if(name==='@decky/ui')return {PanelSection:'PanelSection',PanelSectionRow:'PanelSectionRow',DialogButton:'DialogButton',Focusable:'Focusable',staticClasses:{}};
  if(name==='@decky/api')return {callable:key=>api[key],definePlugin:fn=>fn,toaster:{toast(){}}};
  throw Error(name);
 }};
 vm.runInNewContext(code,context);
 const text=value=>Array.isArray(value)?value.map(text).join(''):value?.props?text(value.props.children):value==null?'':String(value);
 const walk=value=>Array.isArray(value)?value.flatMap(walk):value?.props?[value,...walk(value.props.children)]:[];
 let tree;
 const render=()=>{index=0;tree=context.exports.testView();};
 const buttons=()=>walk(tree).filter(n=>n.type==='DialogButton');
 const button=label=>buttons().find(n=>text(n.props.children)===label);
 const select=label=>{button(label).props.onClick();render();};
 render();
 if(openUpdates)select('Updates');
 return {render,button,buttons,select,text:()=>text(tree),nodes:()=>walk(tree)};
}

(async()=>{
 const library=view(null,null,false);
 // Steam's DialogButton sets a 160px minimum at higher specificity than two classes.
 // The narrow panel needs its own scope and shrinkable columns for both button rows.
 const panel=library.nodes().find(n=>n.props.className==='dwg-panel');
 const css=library.nodes().find(n=>n.type==='style').props.children;
 assert.ok(panel.props.id);
 const rulesFor=cls=>css.split('#'+panel.props.id+' .'+cls+' {')[1].split('}')[0];
 assert.match(rulesFor('dwg-button'),/min-width:\s*0\b/);
 for(const [cls,count] of [['dwg-tabs',3],['dwg-row',2]]){
   assert.ok(rulesFor(cls).includes('repeat('+count+', minmax(0, 1fr))'));
 }
 const rowCount=()=>library.nodes().filter(n=>n.props['flow-children']==='horizontal').length;
 assert.equal(rowCount(),1);
 assert.equal(library.button('Web Games').props['aria-pressed'],true);
 assert.equal(library.buttons().filter(n=>n.props['aria-expanded']===false).length,6);
 assert.ok(!library.button('D2 Survivors'));
 assert.ok(!library.button('Install'));
 const racing='Need for Speed Underground 2 Revived';
 library.select(racing);
 assert.equal(library.button(racing).props['aria-expanded'],true);
 assert.ok(library.button('Install')&&library.button('Uninstall'));
 assert.equal(rowCount(),2);
 assert.ok(library.text().includes('게임패드 지원')&&library.text().includes('Gamepad supported'));
 library.select('Kanto Tactics');
 assert.equal(library.button(racing).props['aria-expanded'],false);
 assert.equal(library.nodes().filter(n=>n.props.role==='status').length,1);
 assert.ok(library.text().includes('터치 조작 권장'));
 library.select('PC Games');
 assert.ok(!library.button(racing)&&!library.button('Install'));
 assert.ok(library.button('Pokebonk Official App'));
 library.select('D2 Survivors');
 assert.ok(library.text().includes('레저렉션') && library.text().includes('Linux app'));
 assert.ok(library.button('Install')&&library.button('Uninstall'));
 library.select('신영걸전');
 assert.ok(library.text().includes('Proton')&&library.text().includes('1GB'));
 assert.ok(library.button('Install')&&library.button('Uninstall'));
 library.select('신영걸전');
 assert.ok(!library.button('Uninstall'));
 library.select('Updates');
 assert.ok(!library.button('신영걸전')&&library.text().includes('Downloads'));
 console.log('PASS: game categories, single expansion, bilingual details, paired actions and updates');
 const release={ok:true,installed_version:'1.2.0',latest_version:'1.3.0',update_available:true};
 let resolve;const pending=new Promise(r=>resolve=r);let downloads=0;
 const page=view(()=>pending,async()=>{downloads++;return {...release,downloaded:true,path:'/home/deck/Downloads/decky-web-games-v1.3.0.zip'};});
 const checking=page.button('Check for Updates').props.onClick();page.render();
 assert.ok(page.text().includes('Checking GitHub'));
 assert.ok(page.buttons().every(b=>b.props.disabled));
 resolve(release);await checking;page.render();
 assert.ok(page.text().includes('새 버전이 있습니다: v1.3.0'));
 assert.ok(page.button('Download v1.3.0'));
 await page.button('Download v1.3.0').props.onClick();page.render();
 assert.equal(downloads,1);assert.ok(page.text().includes('/home/deck/Downloads/decky-web-games-v1.3.0.zip'));
 assert.ok(!page.button('Download v1.3.0'));
 console.log('PASS: check progress, new version/download button and completed file path');
 for(const installed of ['1.3.0','1.4.0-test.5']){
  const latest=view(async()=>({...release,installed_version:installed,update_available:false}),async()=>{throw Error('Must not download');});
  await latest.button('Check for Updates').props.onClick();latest.render();
  assert.ok(latest.text().includes('최신 버전입니다.'));
  assert.ok(!latest.button('Download v1.3.0'));
 }
 const failed=view(async()=>{throw Error('offline');});
 await failed.button('Check for Updates').props.onClick();failed.render();
 assert.ok(failed.text().includes('offline'));
 assert.ok(failed.nodes().some(n=>n.props.role==='status'&&n.props.className.includes('dwg-error')));
 assert.equal(failed.button('Check for Updates').props.disabled,false);
 console.log('PASS: current/newer builds hide downloads; errors allow retry');
})();
