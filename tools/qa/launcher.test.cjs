'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

function appLoader() {
  const source = read('g4dev/launcher/src/js/main.js');
  const fragment = source.match(/^  var appsSig = null;[\s\S]*?^  };/m);
  assert.ok(fragment, 'app loader is available');
  let apps = [{id:'test.app', title:'Test', visible:true}];
  let events = 0, writes = 0;
  const urls = [];
  const G4 = {data:{}, api:async url => { urls.push(url); return {apps:JSON.parse(JSON.stringify(apps))}; }, emit:name => { assert.equal(name,'apps'); events++; }};
  vm.runInNewContext(fragment[0], {G4, localStorage:{setItem(){writes++;}}, Date});
  return {G4, urls, state:()=>({events,writes}), change:value => {apps=value;}};
}

test('an unchanged app list preserves the existing rows', async () => {
  const h = appLoader();
  await h.G4.loadApps();
  await h.G4.loadApps();
  assert.deepEqual(h.state(), {events:1,writes:1});
  assert.equal(h.G4.data.appMap['test.app'].title,'Test');
});

test('adding or updating an app triggers a row update', async () => {
  const h = appLoader();
  await h.G4.loadApps();
  h.change([{id:'test.app',title:'Updated'}, {id:'new.app',title:'New'}]);
  await h.G4.loadApps();
  assert.deepEqual(h.state(), {events:2,writes:2});
  assert.equal(h.G4.data.appMap['test.app'].title,'Updated');
  assert.ok(h.G4.data.appMap['new.app']);
});

test('an explicit refresh rebuilds unchanged rows without rewriting the cache', async () => {
  const h = appLoader();
  await h.G4.loadApps();
  await h.G4.loadApps(true);
  assert.deepEqual(h.state(), {events:2,writes:1});
  assert.equal(h.urls[1],'/api/apps?refresh=1');
});

function diagnostics() {
  let time = 22000, observer;
  const handlers = {}, timers = [];
  const document = {visibilityState:'visible', activeElement:null, body:{classList:{contains:()=>false}},
    addEventListener:(name,fn) => { (handlers[name] ||= []).push(fn); }, getElementById:()=>null, getElementsByTagName:()=>[]};
  const window = {G4:{current:()=> 'home',data:{}}, addEventListener(){}};
  const context = {document,window,G4:window.G4,location:{protocol:'http:',search:''}, Date,
    performance:{now:()=>time}, PerformanceObserver:class { constructor(fn){observer=fn;} observe(){} },
    setTimeout:(fn,ms) => {timers.push({fn,ms});return timers.length;}, clearTimeout(){}, setInterval(){},
    requestAnimationFrame:fn => {time+=16;fn();}};
  vm.runInNewContext(read('g4dev/launcher/src/js/diag.js'), context);
  return {stats:()=>window.G4D.stats(), dispatch:(name,event={})=>{for(const fn of handlers[name]||[])fn(event);},
    task:duration=>observer({getEntries:()=>[{duration,startTime:time}]}), finish:()=>timers.filter(t=>t.ms===3000).forEach(t=>t.fn())};
}

test('pointer visibility events do not count as keys or consume the event', () => {
  const h = diagnostics();
  const event = {preventDefault(){assert.fail('event consumed');},stopPropagation(){assert.fail('event blocked');}};
  for (const keyCode of [1536,1537,1536]) h.dispatch('keydown',{...event,keyCode});
  assert.equal(h.stats().keys,0);
  h.dispatch('keydown',{...event,keyCode:40});
  assert.equal(h.stats().keys,1);
});

test('return diagnostics include a long task in the observation window', () => {
  const h = diagnostics();
  h.dispatch('visibilitychange');
  h.task(520);
  h.finish();
  assert.equal(h.stats().resumes,1);
  assert.equal(h.stats().resumeMaxMs,520);
});

test('memory monitoring selects the renderer rather than a tracing helper', () => {
  const source = read('g4dev/service/lib/diag.js');
  const declaration = source.match(/^const isRenderer = .*;$/m);
  assert.ok(declaration);
  const isRenderer = vm.runInNewContext(declaration[0]+'\nisRenderer');
  assert.equal(isRenderer('wam\0--app-id=com.g4dev.home\0--type=renderer\0'),true);
  assert.equal(isRenderer('wam\0--app-id=com.g4dev.home\0--type=utility\0'),false);
  assert.equal(isRenderer('wam\0--app-id=other.app\0--type=renderer\0'),false);
});

test('HDMI favorites use connected-device information and retain a fallback', () => {
  const source = read('g4dev/launcher/src/js/home.js');
  const fragment = source.match(/^  function hdmiDevice\(id\) \{[\s\S]*?^  \}/m);
  assert.ok(fragment);
  const G4 = {API:'http://127.0.0.1:8765',data:{home:{inputs:[{appId:'com.webos.app.hdmi1',connected:true,device:'PlayStation 5',icon:'/brandlogo/console.png'}]}}};
  const device = vm.runInNewContext(fragment[0]+'\nhdmiDevice', {G4});
  assert.equal(device('com.webos.app.hdmi1').name,'PlayStation 5');
  assert.equal(device('com.webos.app.hdmi1').game,true);
  assert.match(device('com.webos.app.hdmi1').icon,/\/api\/inputicon\?f=/);
  G4.data.home.inputs[0].connected=false;
  assert.equal(device('com.webos.app.hdmi1'),null);
  assert.equal(device('com.webos.app.hdmi2'),null);
});
