import test from 'node:test';
import assert from 'node:assert/strict';
import {placeCompactTitles,taskTitleMode} from '../src/taskLabels.ts';

const task=(id,x,y,width=18,height=50)=>({id,x,y,width,height,title:id});

test('tiny task titles stay beside their own blocks instead of migrating across the canvas',()=>{
 const tasks=[task('a',300,500),task('b',340,505),task('c',380,510),task('d',420,515)];
 const titles=placeCompactTitles(tasks);
 assert.equal(titles.length,4);
 for(const title of titles){
  const original=tasks.find(t=>t.id===title.id);
  assert.ok(Math.abs(title.left)<=20,`horizontal offset too large for ${title.id}`);
  assert.ok(Math.abs(title.top)<=original.height+74,`vertical offset too large for ${title.id}`);
 }
 assert.ok(new Set(titles.map(t=>t.top)).size>1,'close titles should nudge into at least two positions');
});

test('wide and moderately wide tasks keep their titles directly inside the block',()=>{
 assert.deepEqual(placeCompactTitles([task('a',300,500,280),task('b',700,650,160)]),[]);
});

test('compact titles do not move when another wide task overlaps a block',()=>{
 const titles=placeCompactTitles([task('a',300,500,260,85),task('b',350,535,280,90),task('c',620,800,20)]);
 assert.equal(titles.length,1);
 assert.equal(titles[0].id,'c');
});

test('near-top compact titles stay below the sticky time ruler',()=>{
 const titles=placeCompactTitles([task('a',2,88),task('b',60,92)]);
 for(const title of titles){const original=title.id==='a'?task('a',2,88):task('b',60,92);assert.ok(original.y+title.top>=82)}
});

test('tall narrow screenshot tasks keep their title inside and only time outside',()=>{
 assert.equal(taskTitleMode({width:76,height:176,title:'Library Checkup'}),'vertical');
 assert.equal(taskTitleMode({width:150,height:145,title:'AA+Retinol+Palmitate'}),'vertical');
});

test('truly tiny or short blocks keep their nearby external title',()=>{
 assert.equal(taskTitleMode({width:22,height:176,title:'Library Checkup'}),'compact');
 assert.equal(taskTitleMode({width:76,height:66,title:'Library Checkup'}),'compact');
 assert.equal(taskTitleMode({width:76,height:88,title:'Long procedure description',checklistCount:3,hasProject:true}),'compact');
 assert.equal(taskTitleMode({width:210,height:54,title:'Short task'}),'standard');
});

test('compact-title positions skip tasks whose title fits vertically inside',()=>{
 const inside={...task('tall',120,260,76,176),title:'Library Checkup',layout:'vertical'};
 const tiny={...task('tiny',280,280,18,44),title:'Tiny',layout:'compact'};
 assert.deepEqual(placeCompactTitles([inside,tiny]).map(t=>t.id),['tiny']);
});

test('short titles sit close to their boxes, while longer and project labels reserve enough room',()=>{
 const basic={...task('short',360,500,76,58),title:'Screening Plan'};
 const longer={...task('long',700,500,76,58),title:'Cell isolation and sequencing quality control'};
 const project={...task('project',1050,500,76,58),title:'Screening Plan',hasProject:true};
 const positions=placeCompactTitles([basic,longer,project]);
 assert.equal(positions.find(t=>t.id==='short').top,-39,'single-line title should no longer reserve 58px above the box');
 assert.ok(positions.find(t=>t.id==='long').top<-39,'wrapped title needs more headroom');
 assert.ok(positions.find(t=>t.id==='project').top<-39,'project chip needs more headroom');
});

test('a fixed notes marker does not change the placement of the task title',()=>{
 const narrow={id:'notes',x:100,y:500,width:76,height:100,title:'Library Checkup'};
 const withNotes={...narrow,hasNotes:true};
 assert.equal(taskTitleMode(narrow),taskTitleMode(withNotes));
 assert.deepEqual(placeCompactTitles([narrow]),placeCompactTitles([withNotes]));
});
