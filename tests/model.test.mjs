import test from 'node:test';
import assert from 'node:assert/strict';
import {validData,reaches,recordHTML,dateKey,nextTaskStatus,groupMovementIds,boundedGroupDragY,nudgeTaskSelection,verticalEdgeScrollSpeed,splitConnection,duplicateTaskSelection,badgeTagValid,badgeSelectionIds,setTaskBadge,badgeTextColor} from '../src/model.ts';
const task={id:'a',title:'<script>alert(1)</script>',start:'2026-10-19T14:45',duration:15,prep:150,y:40,height:66,color:'#628875',project:'Test',priority:'High',status:'Planned',notes:'A & B',checklist:[{text:'<unsafe>',done:false}],floating:false};
const data={tasks:[task],edges:[],questions:[],notes:'notes'};
test('task groups persist in a valid saved planner without breaking older tasks',()=>{
 const second={...task,id:'b',title:'Second grouped task'};
 assert.equal(validData({...data,tasks:[{...task,groupId:'group-1'},{...second,groupId:'group-1'}]}),true);
 assert.equal(validData({...data,tasks:[{...task,groupId:17}]}),false);
 assert.equal(validData({...data,tasks:[{...task,groupId:''}]}),false);
 assert.equal(validData(data),true);
});
test('dragging one grouped task moves every member, preserving other task groups',()=>{
 const tasks=[{id:'a',groupId:'one'},{id:'b',groupId:'one'},{id:'c',groupId:'two'},{id:'d',groupId:'two'},{id:'e'}];
 assert.deepEqual(groupMovementIds(tasks,['a']),['a','b']);
 assert.deepEqual(groupMovementIds(tasks,['a','c']),['a','b','c','d']);
 assert.deepEqual(groupMovementIds(tasks,['e']),['e']);
});
test('inserting a task onto an arrow replaces A to B with A to C and C to B',()=>{
 const edges=[{id:'first',from:'A',to:'B',dashed:true},{id:'unrelated',from:'A',to:'D',dashed:false}];
 const result=splitConnection(edges,'first','C','new-first','new-second');
 assert.deepEqual(result,[
  {id:'new-first',from:'A',to:'C',dashed:true},
  {id:'new-second',from:'C',to:'B',dashed:true},
  edges[1],
 ]);
 assert.equal(edges.length,2,'original planner graph must remain untouched for undo');
 assert.deepEqual(splitConnection([{id:'x',from:'A',to:'B',dashed:false}],'x','C','a','b').map(e=>e.dashed),[false,false]);
 assert.throws(()=>splitConnection(edges,'missing','C','a','b'),/no longer exists/);
});
test('dragging a lower selected task cannot hide an upper selected task behind the ruler',()=>{
 const tasks=[{id:'seeded',y:210},{id:'viability',y:32},{id:'unselected',y:5}];
 const selected=new Set(['seeded','viability']);
 const dy=boundedGroupDragY(tasks,selected,-140,12);
 assert.equal(dy,-20);
 assert.equal(tasks[0].y+dy,190);
 assert.equal(tasks[1].y+dy,12);
 assert.equal(tasks[2].y,5);
 // A single dragged item may still move until its own top reaches the boundary.
 assert.equal(boundedGroupDragY(tasks,new Set(['seeded']),-140,12),-140);
});
test('group drag uses the scrolled viewport edge and preserves already hidden positions',()=>{
 const tasks=[{id:'upper',y:60},{id:'lower',y:220}];
 assert.equal(boundedGroupDragY(tasks,new Set(['upper','lower']),-200,-100),-160);
 assert.equal(boundedGroupDragY([{id:'upper',y:-35},{id:'lower',y:120}],new Set(['upper','lower']),-80,12),0);
 assert.equal(boundedGroupDragY([{id:'upper',y:-35},{id:'lower',y:120}],new Set(['upper','lower']),60,12),60);
});
test('expanded canvas allows three screens of upward motion while keeping groups inside real bounds',()=>{
 const padding=650*3,canvasTop=12-padding;
 const members=[{id:'cell-seeded',y:160},{id:'viability',y:15}];
 const ids=new Set(members.map(t=>t.id));
 assert.equal(boundedGroupDragY(members,ids,-600,canvasTop),-600);
 assert.equal(boundedGroupDragY(members,ids,-3000,canvasTop),canvasTop-15);
 assert.equal(members[0].y-members[1].y,145);
});
test('drag edge auto-scroll has a quiet center and speeds up near edges',()=>{
 const top=180,bottom=800;
 assert.equal(verticalEdgeScrollSpeed(500,top,bottom),0);
 assert.equal(verticalEdgeScrollSpeed(top+72,top,bottom),0);
 assert.ok(verticalEdgeScrollSpeed(top+10,top,bottom)<0);
 assert.ok(verticalEdgeScrollSpeed(bottom-10,top,bottom)>0);
 assert.equal(verticalEdgeScrollSpeed(top-100,top,bottom),-19);
 assert.equal(verticalEdgeScrollSpeed(bottom+100,top,bottom),19);
});
test('task quick action cycles planned to done to failed to planned',()=>{
 const statuses=['Planned'];for(let i=0;i<3;i++)statuses.push(nextTaskStatus(statuses[i]));
 assert.deepEqual(statuses,['Planned','Done','Failed','Planned']);
 assert.equal(nextTaskStatus('In progress'),'Done');
 assert.equal(nextTaskStatus('Stopped'),'Done');
 assert.equal(validData({...data,tasks:[{...task,status:'Failed'}]}),true);
});
test('backup validation rejects malformed data before replacement',()=>{assert.equal(validData(data),true);assert.equal(validData({...data,tasks:[{...task,duration:-1}]}),false);assert.equal(validData({...data,tasks:[task,task]}),false);assert.equal(validData({...data,edges:[{id:'e',from:'a',to:'missing',dashed:false}]}),false);assert.equal(validData({...data,tasks:[{...task,color:'red" onload="bad'}]}),false)});
test('a tag attached to a task remains valid at coordinate 0,0',()=>{
 const tag={id:'tag1',taskId:'a',x:0,y:0,text:'Urgent',color:'#b83f4b',shape:'flag'};
 assert.equal(validData({...data,tags:[tag]}),true);
 assert.equal(validData({...data,tags:[{...tag,taskId:'missing'}]}),false);
 assert.equal(validData({...data,tags:[{...tag,taskId:undefined}]}),false);
});
test('canvas Ask & discuss notes persist with optional anchor, color, and vertical position',()=>{
 const note={id:'question1',text:'Ask B about reagent C',done:false,at:'2026-10-22T10:15',y:145,color:'#ffefb1'};
 const pinned={...data,questions:[note]};
 assert.equal(validData(pinned),true);
 assert.equal(validData({...data,questions:[{id:'legacy',text:'Older question',done:false}]}),true);
 assert.equal(validData({...data,questions:[{...note,color:'not-a-color'}]}),false);
 assert.equal(validData({...data,questions:[{...note,at:'not-a-date'}]}),false);
 const html=recordHTML(pinned,new Date('2026-10-19T00:00'));
 assert.match(html,/ASK \/ DISCUSS/);
 assert.match(html,/Ask B about reagent C/);
});
test('notes without canvas positions validate and stay off the archived timeline',()=>{
 const note={id:'unpinned-1',text:'Order antibodies',done:false,pinned:false,color:'#ffefb1'};
 const saved={...data,questions:[note]};
 assert.equal(validData(saved),true);
 assert.equal(validData({...data,questions:[{...note,pinned:'no'}]}),false);
 const html=recordHTML(saved,new Date('2026-10-19T00:00'));
 assert.match(html,/Order antibodies/);
 assert.doesNotMatch(html,/ASK \/ DISCUSS<\/text>/);
});
test('independent quick notes validate, survive snapshots, and reject duplicate IDs',()=>{
 const note={id:'reference-1',title:'Shipping address',details:'123 Lab Street'};
 const withNotes={...data,quickNotes:[note]};
 assert.equal(validData(data),true,'old planner backups without Quick notes remain valid');
 assert.equal(validData(withNotes),true);
 assert.equal(validData({...withNotes,quickNotes:[note,note]}),false);
 assert.equal(validData({...withNotes,quickNotes:[{...note,details:null}]}),false);
 const html=recordHTML(withNotes,new Date('2026-10-19T00:00'));
 assert.match(html,/Quick notes/);
 assert.match(html,/Shipping address/);
 assert.match(html,/123 Lab Street/);
});
test('reserved time blocks validate and persist in complete snapshots without breaking old databases',()=>{
 const band={id:'reserved-1',title:'Lab meeting',start:'2026-10-19T13:00',end:'2026-10-19T14:00',color:'#687c91',notes:'Only passive incubation can run'};
 const withBand={...data,timeBlocks:[band]};
 assert.equal(validData(data),true,'pre-existing saved files without timeBlocks stay readable');
 assert.equal(validData(withBand),true);
 assert.equal(validData({...withBand,timeBlocks:[band,band]}),false,'duplicate blocks rejected');
 assert.equal(validData({...withBand,timeBlocks:[{...band,end:band.start}]}),false,'zero duration rejected');
 assert.equal(validData({...withBand,timeBlocks:[{...band,start:'not a date'}]}),false);
 assert.equal(validData({...withBand,timeBlocks:[{...band,color:'javascript:alert(1)'}]}),false);
 const html=recordHTML(withBand,new Date('2026-10-19T00:00'));
 assert.match(html,/Lab meeting/);
 assert.match(html,/Only passive incubation can run/);
 assert.match(html,/Reserved time/);
});
test('graph traversal detects branches and loops without hanging',()=>{const edges=[{from:'a',to:'b'},{from:'a',to:'c'},{from:'c',to:'d'}];assert.equal(reaches(edges,'a','d'),true);assert.equal(reaches(edges,'d','a'),false);assert.equal(reaches([...edges,{from:'d',to:'a'}],'d','b'),true)});
test('archived HTML is standalone and escapes task input',()=>{const html=recordHTML(data,new Date('2026-10-19T00:00'));assert.match(html,/<svg/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/150 min preparation/);assert.match(html,/A &amp; B/);assert.equal(dateKey(new Date(2026,9,19)),'2026-10-19')});

test('duplicating selected tasks preserves relative placement, attaches tags, and copies internal links only',()=>{
 let next=0;const id=()=>`copy-${++next}`,local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const a={...task,id:'a',title:'Seed',start:'2026-11-12T09:00',groupId:'old-group',checklist:[{text:'Prepare',done:true}]};
 const b={...task,id:'b',title:'Treat',start:'2026-11-12T14:30',y:200,groupId:'old-group'};
 const c={...task,id:'c',title:'Analyze',start:'2026-11-13T10:00',y:400};
 const edges=[{id:'ab',from:'a',to:'b',dashed:false},{id:'bc',from:'b',to:'c',dashed:true}];
 const tags=[{id:'label',taskId:'a',x:0,y:0,text:'Important',color:'#b83f4b',shape:'flag'}];
 const original={tasks:[a,b,c],edges,tags,questions:[],notes:''};
 const out=duplicateTaskSelection(original,['b','a'],id,local);
 assert.equal(out.newIds.length,2);
 assert.equal(out.tasks.length,5);
 const copiedA=out.tasks.find(t=>t.id===out.newIds[0]),copiedB=out.tasks.find(t=>t.id===out.newIds[1]);
 assert.equal(copiedA.title,'Seed (copy)');
 assert.equal(copiedB.title,'Treat (copy)');
 assert.equal(copiedA.start,'2026-11-12T10:00');
 assert.equal(copiedB.start,'2026-11-12T15:30');
 assert.equal(copiedA.y,a.y+70);
 assert.equal(copiedB.y,b.y+70);
 assert.equal(copiedB.y-copiedA.y,b.y-a.y);
 assert.equal(copiedA.groupId,copiedB.groupId);
 assert.notEqual(copiedA.groupId,'old-group');
 assert.notEqual(copiedA.checklist,a.checklist);
 assert.notEqual(copiedA.checklist[0],a.checklist[0]);
 assert.equal(out.edges.length,3);
 assert.deepEqual(out.edges.at(-1),{id:out.edges.at(-1).id,from:copiedA.id,to:copiedB.id,dashed:false});
 assert.equal(out.tags.length,2);
 assert.equal(out.tags.at(-1).taskId,copiedA.id);
 assert.equal(out.tags.at(-1).text,'Important');
 assert.equal(validData({...original,tasks:out.tasks,edges:out.edges,tags:out.tags}),true);
 assert.deepEqual(original.tasks,[a,b,c],'undo data remains untouched');
 assert.equal(original.edges.length,2);
});
test('right-click on an unselected task duplicates only that task; single group member is detached',()=>{
 let next=0;const newId=()=>`id-${++next}`,format=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const other={...task,id:'b',title:'Other'};
 const grouped={...task,id:'a',groupId:'group'};
 const out=duplicateTaskSelection({tasks:[grouped,other],edges:[{id:'edge',from:'a',to:'b',dashed:true}]},['a'],newId,format);
 assert.equal(out.newIds.length,1);
 assert.equal(out.tasks[2].groupId,undefined);
 assert.equal(out.edges.length,1);
 assert.equal(out.tags.length,0);
 assert.equal(out.tasks[2].title,grouped.title+' (copy)');
 assert.equal(validData({...data,tasks:out.tasks,edges:out.edges,tags:out.tags}),true);
});

test('keyboard arrows move single and multiple selected tasks by precise increments',()=>{
 const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const a={...task,start:'2026-10-19T23:45',y:40},b={...task,id:'b',start:'2026-10-20T01:00',y:120},c={...task,id:'c',y:200};
 const tasks=[a,b,c];
 const right=nudgeTaskSelection(tasks,['a','b'],'ArrowRight',-100,500,local);
 assert.equal(right[0].start,'2026-10-20T00:00');
 assert.equal(right[1].start,'2026-10-20T01:15');
 assert.equal(right[2],c);
 assert.equal(right[0].duration,a.duration);
 assert.equal(right[0].prep,a.prep);
 assert.deepEqual(nudgeTaskSelection(right,['a','b'],'ArrowLeft',-100,500,local),tasks);
 const down=nudgeTaskSelection(tasks,['a'],'ArrowDown',-100,500,local);
 assert.equal(down[0].y,52);
 assert.equal(down[0].start,a.start);
 assert.equal(down[1],b);
 assert.deepEqual(nudgeTaskSelection(down,['a'],'ArrowUp',-100,500,local),tasks);
 assert.equal(nudgeTaskSelection(tasks,[],'ArrowUp',-100,500,local),tasks);
});
test('keyboard nudges include grouped tasks and clamp a shared offset at the canvas bounds',()=>{
 const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const tasks=[{...task,groupId:'g',y:15},{...task,id:'b',groupId:'g',y:100},{...task,id:'c',y:45}];
 const up=nudgeTaskSelection(tasks,['b'],'ArrowUp',10,170,local);
 assert.deepEqual(up.map(t=>t.y),[10,95,45]);
 assert.equal(nudgeTaskSelection(up,['b'],'ArrowUp',10,170,local),up);
 const down=nudgeTaskSelection(tasks,['a'],'ArrowDown',10,170,local);
 assert.deepEqual(down.map(t=>t.y),[19,104,45]);
 assert.equal(nudgeTaskSelection(down,['a'],'ArrowDown',10,170,local),down);
 assert.equal(nudgeTaskSelection(tasks,['a'],'ArrowRight',10,170,local)[1].start,'2026-10-19T15:00');
});

test('custom priority badge applies to selected tasks only and restores individual priorities',()=>{
 const tasks=[{...task,id:'a',priority:'1'},{...task,id:'b',priority:'4'},{...task,id:'c',priority:'3'}];
 const chosen=badgeSelectionIds('a',['a','b']);
 assert.deepEqual(chosen,['a','b']);
 assert.deepEqual(badgeSelectionIds('c',['a','b']),['c']);
 const tagged=setTaskBadge(tasks,chosen,{text:' Boss ',color:'#cc9933'});
 assert.deepEqual(tagged[0].badgeTag,{text:'Boss',color:'#cc9933'});
 assert.deepEqual(tagged[1].badgeTag,tagged[0].badgeTag);
 assert.equal(tagged[2],tasks[2]);
 assert.equal(validData({...data,tasks:tagged}),true);
 assert.equal(validData({...data,tasks:JSON.parse(JSON.stringify(tagged))}),true);
 const edited=setTaskBadge(tagged,chosen,{text:'Tentative',color:'#224477'});
 assert.equal(edited[1].badgeTag.text,'Tentative');
 assert.equal(edited[1].badgeTag.color,'#224477');
 const restored=setTaskBadge(edited,chosen,null);
 assert.deepEqual(restored.map(t=>t.priority),['1','4','3']);
 assert.ok(restored.every(t=>!t.badgeTag));
 const assigned=setTaskBadge(edited,chosen,null,'2');
 assert.deepEqual(assigned.map(t=>t.priority),['2','2','3']);
 assert.ok(assigned.every(t=>!t.badgeTag));
});
test('custom tag validation and readable text colors',()=>{
 assert.equal(badgeTagValid({text:'A1',color:'#ffffff'}),true);
 assert.equal(badgeTagValid({text:' ',color:'#ffffff'}),false);
 assert.equal(badgeTagValid({text:'x',color:'bad'}),false);
 assert.equal(validData({...data,tasks:[{...task,badgeTag:{text:'Boss',color:'bad'}}]}),false);
 assert.equal(badgeTextColor('#ffffff'),'#202020');
 assert.equal(badgeTextColor('#000000'),'#ffffff');
 const html=recordHTML({...data,tasks:[{...task,badgeTag:{text:'<Boss>',color:'#ffffff'}}]},new Date('2026-10-19T00:00'));
 assert.match(html,/&lt;Boss&gt;/);
});
