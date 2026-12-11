'use client';
import {validData,reaches,recordHTML,nextTaskStatus,groupMovementIds,boundedGroupDragY,nudgeTaskSelection,verticalEdgeScrollSpeed,splitConnection,duplicateTaskSelection,badgeSelectionIds,setTaskBadge,badgeTextColor,type BadgeTag} from './model';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Plus,Search,ChevronLeft,ChevronRight,Check,ArrowUpRight,SlidersHorizontal,Archive,Link2,Download,StickyNote,MessageCircle,CalendarDays,Undo2,RotateCcw,X,FlaskConical,Maximize2,Minimize2,PanelTopClose,PanelTopOpen,ListChecks,FileText,Tag as TagIcon} from 'lucide-react';
import GithubSyncPanel from './GithubSyncPanel';
import DailySchedule from './DailySchedule';
import QuickNotesPanel from './QuickNotesPanel';
import {mergeQuickNotes,parseQuickNotes,QUICK_NOTES_STORAGE_KEY,type QuickNote} from './quickNotes';
import {placeCompactTitles,taskTitleMode} from './taskLabels';
import {visiblePinnedNotes,type NoteOrder} from './noteInbox';
import {taskVisibleOnCanvas,noteVisibleOnCanvas,connectionVisuallyDone} from './canvasVisibility';
import {wheelZoom,anchoredScrollLeft,canvasY as scaledCanvasY,fromCanvasY as inverseCanvasY,fromCanvasDeltaY,canvasHeight,anchoredScrollTop} from './canvasZoom';
import {visibleDayCount,isWeekend} from './timelineView';
import {marqueeBounds,marqueeOverlaps,combineMarqueeSelection} from './marqueeSelection';
import {sourceConnectionY,connectionBezierPath} from './connectionGeometry';
import {hourLabel12,halfDayBands} from './hourRuler';
import {durationParts,taskEnd,withDuration,type DurationAnchor} from './taskDuration';
import {recordUndoStep,takeUndoStep} from './undoHistory';
type Task={id:string,title:string,start:string,duration:number,y:number,height:number,color:string,project:string,priority:string,status:string,prep:number,notes:string,checklist:{text:string,done:boolean}[],floating:boolean,groupId?:string,badgeTag?:BadgeTag};
type Tag={id:string,x:number,y:number,text:string,color:string,shape:'flag'|'pill'|'diamond',taskId?:string};
type CanvasContext={x:number,y:number,taskId?:string,edgeId?:string,badge?:boolean,at:Date,canvasY:number};
type Question={id:string,text:string,done:boolean,at?:string,y?:number,color?:string,pinned?:boolean};
type TimeBlock={id:string,title:string,start:string,end:string,color:string,notes:string};
type Edge={id:string,from:string,to:string,dashed:boolean};
type Data={tasks:Task[],edges:Edge[],questions:Question[],notes:string,tags?:Tag[],timeBlocks?:TimeBlock[],quickNotes?:QuickNote[]};
const colors=['#267a9c','#8054b7','#d17e28','#bd4969','#27866a','#a451a7','#607b2b','#b75334'];
const starterTags=[{text:'Urgent',color:'#b83f4b'},{text:'Waiting',color:'#9a6b39'},{text:'Incubation',color:'#527a9c'},{text:'Imaging',color:'#7557a7'},{text:'Analysis',color:'#387c80'},{text:'Follow-up',color:'#a36280'},{text:'Reagents',color:'#628a4b'},{text:'Meeting',color:'#7d718b'},{text:'Deadline',color:'#b85a32'},{text:'Personal',color:'#53776a'}];
const noteColors=['#ffefb1','#d7eaf4','#e4d9f7','#dcefd9','#f9dadd','#fde5cf'];
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
const day=(d:Date)=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
const monday=(d:Date)=>{d=day(d);d.setDate(d.getDate()-(d.getDay()+6)%7);return d};
const addDays=(d:Date,n:number)=>{d=new Date(d);d.setDate(d.getDate()+n);return d};
const local=(d:Date)=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
const fmt=(d:Date)=>d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
const durationLabel=(minutes:number)=>{const total=Math.max(0,Math.round(minutes));const h=Math.floor(total/60),m=total%60;return [h?`${h} h`:'',m?`${m} min`:''].filter(Boolean).join(' ')||'0 min'};
const taskTimeLabel=(start:string,duration:number)=>{const a=new Date(start),b=new Date(a.getTime()+duration*60000);const time=(d:Date)=>d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});const overnight=day(a).getTime()!==day(b).getTime()?' next day':'';return `${time(a)}–${time(b)}${overnight} (${durationLabel(duration)})`};
const snapHalfHour=(value:Date)=>{const d=new Date(value);d.setMinutes(Math.round((d.getMinutes()+d.getSeconds()/60)/30)*30,0,0);return d};
const priorityNumber=(value:string)=>/^[1-5]$/.test(value)?Number(value):value==='High'?2:value==='Low'?4:3;
const priorityNames=['','Critical','High','Normal','Low','Someday'];
// The old default "New project" is a placeholder, not an actual assigned project.
const projectName=(value:string)=>value.trim().toLowerCase()==='new project'?'':value.trim();
const projectBadgeColors=['#416a8a','#736095','#277c6d','#ad663e','#8b5276','#627b39'];
const projectBadgeColor=(name:string)=>projectBadgeColors[(Array.from(name.toLowerCase()).reduce((sum,char)=>sum*31+char.charCodeAt(0),0)>>>0)%projectBadgeColors.length];
function sample():Data {const m=monday(new Date());const t=(title:string,di:number,h:number,duration:number,y:number,color:string,project:string,prep=0):Task=>({id:uid(),title,start:local(new Date(addDays(m,di).setHours(Math.floor(h),Math.round(h%1*60),0,0))),duration,y,height:66,color,project,priority:'Normal',status:'Planned',prep,notes:'',checklist:[],floating:false});const tasks=[t('Order cell lines',0,14.75,15,90,colors[0],'Cell experiments',285),t('SV589 · Erastin treatment',1,10,120,40,colors[0],'Cell experiments'),t('Huh7 · AA treatment',1,10,120,150,colors[4],'Cell experiments'),t('Fix & prepare',1,16,60,40,colors[0],'Cell experiments'),t('Antibody incubation',2,8,60,40,colors[0],'Cell experiments'),t('Confocal imaging',3,8,120,40,colors[0],'Cell experiments'),t('Cell viability readout',2,11,90,150,colors[4],'Cell experiments'),t('Manuscript · outline',0,10,90,300,colors[1],'Manuscript'),t('Manuscript · first draft',7,10,120,300,colors[1],'Manuscript'),t('Manuscript · revision',14,10,120,300,colors[1],'Manuscript')];tasks[0].start=local(new Date(addDays(m,0).setHours(14,45))); tasks[0].checklist=[{text:'Confirm cell lines and plate numbers',done:false},{text:'Submit order before 3 pm',done:false}]; return {tasks,edges:[[0,1],[0,2],[1,3],[3,4],[4,5],[2,6],[7,8],[8,9]].map(([a,b])=>({id:uid(),from:tasks[a].id,to:tasks[b].id,dashed:b===5})),questions:[{id:uid(),text:'Confirm antibody dilution with the team',done:false},{id:uid(),text:'Ask about confocal availability on Thursday',done:false}],notes:''};}
function download(name:string,content:string,type='application/json'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
export default function Planner(){
 const [dailyOpen,setDailyOpen]=useState(false);
 const [selectedColor,setSelectedColor]=useState(0),[drawing,setDrawing]=useState<{x:number,y:number,w:number,h:number}|null>(null),[timeBlockPreview,setTimeBlockPreview]=useState<{x:number,w:number}|null>(null),[timeBlockEdit,setTimeBlockEdit]=useState<TimeBlock|null>(null),[linkPreview,setLinkPreview]=useState<{from:string,toX:number,toY:number}|null>(null),[snapPreview,setSnapPreview]=useState<Date|null>(null),[focusMode,setFocusMode]=useState(false),[focusControls,setFocusControls]=useState(true),[tagMode,setTagMode]=useState(false),[noteMode,setNoteMode]=useState(false),[noteEdit,setNoteEdit]=useState<Question|null>(null),[expandedNote,setExpandedNote]=useState<string|null>(null),[checklistOpen,setChecklistOpen]=useState<{id:string,x:number,y:number}|null>(null),[checklistDraft,setChecklistDraft]=useState(''),[hoveredNote,setHoveredNote]=useState<string|null>(null),[tagEdit,setTagEdit]=useState<Tag|null>(null),[selectedEdge,setSelectedEdge]=useState<string|null>(null),[selectedIds,setSelectedIds]=useState<string[]>([]),[marquee,setMarquee]=useState<{left:number,top:number,width:number,height:number,count:number}|null>(null),[contextMenu,setContextMenu]=useState<CanvasContext|null>(null),[inlineTitle,setInlineTitle]=useState<{id:string,value:string}|null>(null);
 const [undoCount,setUndoCount]=useState(0);
 const [badgeEdit,setBadgeEdit]=useState<{ids:string[],text:string,color:string}|null>(null);
 const [data,setData]=useState<Data>({tasks:[],edges:[],questions:[],notes:'',tags:[],quickNotes:[]}),[loaded,setLoaded]=useState(false),[message,setMessage]=useState('Loading planner…'),[revision,setRevision]=useState(0),[dirty,setDirty]=useState(false),[githubSaveRequest,setGithubSaveRequest]=useState(0),[week,setWeek]=useState(()=>monday(new Date())),[focusDate,setFocusDate]=useState(()=>day(new Date())),[zoom,setZoom]=useState(1),[verticalZoom,setVerticalZoom]=useState(1),[view,setView]=useState<'week'|'three'|'day'>('three'),[night,setNight]=useState(true),[edit,setEdit]=useState<Task|null>(null),[durationAnchor,setDurationAnchor]=useState<DurationAnchor>('start'),[selected,setSelected]=useState<string|null>(null),[linkFrom,setLinkFrom]=useState<string|null>(null),[dashed,setDashed]=useState(false),[hidden,setHidden]=useState<string[]>([]),[unfinishedOnly,setUnfinishedOnly]=useState(false),[filterMode,setFilterMode]=useState('projects'),[search,setSearch]=useState(''),[panel,setPanel]=useState('discuss'),[bottomPanelHeight,setBottomPanelHeight]=useState<number|null>(null),[question,setQuestion]=useState(''),[noteSearch,setNoteSearch]=useState(''),[notePendingOnly,setNotePendingOnly]=useState(true),[noteSort,setNoteSort]=useState<NoteOrder>('original'),[archives,setArchives]=useState<any[]>([]),[history,setHistory]=useState(false),[archiveView,setArchiveView]=useState<any>(null),[now,setNow]=useState(new Date()),[help,setHelp]=useState(false),[viewport,setViewport]=useState(1000),[viewportHeight,setViewportHeight]=useState(650);
 const visibleNotes=visiblePinnedNotes(data.questions,notePendingOnly,noteSort,noteColors).filter(q=>q.text.toLowerCase().includes(noteSearch.trim().toLowerCase()));
 const storageBlocked=useRef(false);
 const scroll=useRef<HTMLDivElement>(null),canvas=useRef<HTMLDivElement>(null),bottomPanelRef=useRef<HTMLElement>(null),titleInput=useRef<HTMLInputElement>(null),notesInput=useRef<HTMLTextAreaElement>(null),focusTaskNotes=useRef(false),taskNotesEditing=useRef<string|null>(null),rightPanMoved=useRef(false),saving=useRef(false),undo=useRef<Data[]>([]),scratchpadEditing=useRef(false),dataRef=useRef(data),noteHoverTimer=useRef<ReturnType<typeof setTimeout>|null>(null),noteDragged=useRef<string|null>(null);dataRef.current=data;
 const zoomValue=useRef(zoom),zoomAnchor=useRef<{contentX:number,cursorX:number,fromZoom:number}|null>(null);
 const verticalZoomValue=useRef(verticalZoom),verticalZoomAnchor=useRef<{contentY:number,cursorY:number,fromZoom:number}|null>(null);
 useLayoutEffect(()=>{zoomValue.current=zoom},[zoom]);
 useLayoutEffect(()=>{verticalZoomValue.current=verticalZoom},[verticalZoom]);
 const clearNoteHover=()=>{if(noteHoverTimer.current!==null){clearTimeout(noteHoverTimer.current);noteHoverTimer.current=null}setHoveredNote(null)};
 const startNoteHover=(id:string)=>{clearNoteHover();noteHoverTimer.current=setTimeout(()=>{setHoveredNote(id);noteHoverTimer.current=null},5000)};
 useEffect(()=>()=>{if(noteHoverTimer.current!==null)clearTimeout(noteHoverTimer.current)},[]);
 useEffect(()=>{if(!scroll.current)return;const observer=new ResizeObserver(entries=>{setViewport(entries[0].contentRect.width);setViewportHeight(entries[0].contentRect.height)});observer.observe(scroll.current);return()=>observer.disconnect()},[]);
 useEffect(()=>{
  const el=scroll.current;if(!el)return;
  const onWheel=(event:WheelEvent)=>{
   if(!event.ctrlKey)return; // Shift + wheel and ordinary scrolling keep their existing behavior.
   event.preventDefault(); // Prevent Chrome from zooming the entire website.
   const before=zoomValue.current,after=wheelZoom(before,event.deltaY,event.deltaMode);
   const rect=el.getBoundingClientRect();
   if(after!==before){
    const cursorX=Math.max(0,Math.min(el.clientWidth,event.clientX-rect.left));
    if(!zoomAnchor.current)zoomAnchor.current={contentX:el.scrollLeft+cursorX,cursorX,fromZoom:before};
    zoomValue.current=after;
    setZoom(after);
   }
   if(event.shiftKey){
    const beforeY=verticalZoomValue.current,afterY=wheelZoom(beforeY,event.deltaY,event.deltaMode);
    if(afterY!==beforeY){
     const cursorY=Math.max(80,Math.min(el.clientHeight,event.clientY-rect.top));
     if(!verticalZoomAnchor.current)verticalZoomAnchor.current={contentY:el.scrollTop+cursorY,cursorY,fromZoom:beforeY};
     verticalZoomValue.current=afterY;
     setVerticalZoom(afterY);
    }
   }
  };
  el.addEventListener('wheel',onWheel,{passive:false});
  return()=>el.removeEventListener('wheel',onWheel);
 },[]);
 // Three viewport-heights above the normal workspace, and at least four below.
 // The bottom grows as content moves down, so tasks never hit an abrupt wall.
 const bufferDays=21,origin=addDays(week,-bufferDays),hours=night?24:14,viewDays=visibleDayCount(view),px=viewport/(viewDays*hours)*zoom,dayW=hours*px,totalDays=70,width=totalDays*dayW,verticalPad=viewportHeight*3,baseHeight=Math.max(2400,viewportHeight*7,...data.tasks.map(t=>t.y+verticalPad+t.height+viewportHeight*2),...data.questions.map(q=>(q.y||0)+verticalPad+viewportHeight*2)),height=canvasHeight(baseHeight,verticalZoom);
 const screenY=(logical:number)=>scaledCanvasY(logical,verticalPad,verticalZoom);
 const logicalY=(pixel:number)=>inverseCanvasY(pixel,verticalPad,verticalZoom);
 const screenHeight=(logical:number)=>logical*verticalZoom;
 const shownFrom=view==='week'?week:view==='three'?addDays(focusDate,-1):focusDate,shownTo=addDays(shownFrom,viewDays-1);
 const startHour=night?0:7,periods=halfDayBands(startHour,hours),coreHoursLeft=Math.max(0,7-startHour)*px,coreHoursWidth=Math.max(0,Math.min(startHour+hours,17)-Math.max(startHour,7))*px;
 const x=(d:Date)=>{const n=Math.round((day(d).getTime()-origin.getTime())/86400000);return (n*hours+(night?d.getHours()+d.getMinutes()/60:Math.max(0,Math.min(14,d.getHours()+d.getMinutes()/60-7))))*px};
 const fromX=(p:number)=>{const h=Math.max(0,p)/px,n=Math.floor(h/hours),d=addDays(origin,n);d.setHours((night?0:7)+Math.floor(h%hours),Math.round(((h%hours)%1)*4)*15,0,0);return d};
 const recordUndo=(before:Data)=>setUndoCount(recordUndoStep(undo.current,before));
 const update=(next:Data)=>{if(next===dataRef.current)return;recordUndo(dataRef.current);dataRef.current=next;setData(next);setDirty(true)};
 const changeScratchpad=(text:string)=>{
  if(!scratchpadEditing.current){recordUndo(dataRef.current);scratchpadEditing.current=true}
  const next={...dataRef.current,notes:text};dataRef.current=next;setData(next);setDirty(true);
 };
 // Notes are committed to the real task immediately, while other fields
 // remain a draft until Save task. One undo entry covers a typing session.
 const changeTaskNotes=(id:string,text:string)=>{
  const current=dataRef.current,task=current.tasks.find(t=>t.id===id);
  if(!task||task.notes===text)return;
  if(taskNotesEditing.current!==id){recordUndo(current);taskNotesEditing.current=id}
  const next={...current,tasks:current.tasks.map(t=>t.id===id?{...t,notes:text}:t)};
  dataRef.current=next;setData(next);setDirty(true);
  setEdit(draft=>draft?.id===id?{...draft,notes:text}:draft);
 };
 const performUndo=()=>{
  const previous=takeUndoStep(undo.current);
  if(!previous)return;
  scratchpadEditing.current=false;dataRef.current=previous;setData(previous);setUndoCount(undo.current.length);setDirty(true);
  setSelectedIds([]);setSelected(null);setSelectedEdge(null);setContextMenu(null);
  setLinkFrom(null);setChecklistOpen(null);setExpandedNote(null);
  setMessage('Undid last change · '+undo.current.length+' of 5 undo steps remaining');
 };
 const patch=(id:string,p:Partial<Task>)=>update({...dataRef.current,tasks:dataRef.current.tasks.map(t=>t.id===id?{...t,...p}:t)});
 const openTaskChecklist=(e:React.MouseEvent<HTMLButtonElement>,id:string)=>{
  e.stopPropagation();
  if(checklistOpen?.id===id){setChecklistOpen(null);return}
  const rect=e.currentTarget.getBoundingClientRect(),panelWidth=Math.min(338,window.innerWidth-24),panelHeight=360;
  setChecklistDraft('');
  setChecklistOpen({id,x:Math.max(12,Math.min(rect.left,window.innerWidth-panelWidth-12)),y:rect.bottom+panelHeight+12>window.innerHeight?Math.max(12,rect.top-panelHeight-8):rect.bottom+8});
 };
 const addChecklistStep=(id:string,text:string)=>{
  const task=dataRef.current.tasks.find(t=>t.id===id);if(!task||!text.trim())return;
  patch(id,{checklist:[...task.checklist,{text:text.trim(),done:false}]});setChecklistDraft('');
 };
 const changeChecklistStep=(id:string,index:number,change:Partial<Task['checklist'][number]>|null)=>{
  const task=dataRef.current.tasks.find(t=>t.id===id);if(!task)return;
  patch(id,{checklist:change===null?task.checklist.filter((_,i)=>i!==index):task.checklist.map((step,i)=>i===index?{...step,...change}:step)});
 };
 useEffect(()=>{
  if(!checklistOpen)return;
  const outside=(e:PointerEvent)=>{if(!(e.target as HTMLElement).closest('.task-checklist-popover,.task-checklist-trigger'))setChecklistOpen(null)};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setChecklistOpen(null)};
  window.addEventListener('pointerdown',outside);window.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('keydown',escape)};
 },[checklistOpen]);
 const finishInlineTitle=(id:string,value:string)=>{const task=dataRef.current.tasks.find(t=>t.id===id);const title=value.trim()||'Untitled task';if(task&&task.title!==title)patch(id,{title});setInlineTitle(null)};
 const selectTask=(id:string,append=false)=>{const next=append?(selectedIds.includes(id)?selectedIds.filter(a=>a!==id):[...selectedIds,id]):[id];setSelectedIds(next);setSelected(next.at(-1)||null);setSelectedEdge(null)};
 const applyBadge=(ids:string[],badge:BadgeTag|null,priority?:string)=>{
  const current=dataRef.current,chosen=ids.filter(id=>current.tasks.some(t=>t.id===id));
  if(!chosen.length)return;
  update({...current,tasks:setTaskBadge(current.tasks,chosen,badge,priority)});
  setBadgeEdit(null);setContextMenu(null);
  setMessage(`${badge?'Custom tag “'+badge.text.trim()+'”':priority?'Priority P'+priority:'Original priority restored'} · ${chosen.length} task${chosen.length===1?'':'s'} updated`);
 };
 const openBadgeEditor=(task:Task)=>{
  const ids=badgeSelectionIds(task.id,selectedIds);
  setBadgeEdit({ids,text:task.badgeTag?.text||'',color:task.badgeTag?.color||'#627b96'});
  setContextMenu(null);
 };
 const clearSelection=()=>{setSelectedIds([]);setSelected(null);setSelectedEdge(null)};
 const recolorSelection=(color:string,index:number)=>{const ids=selectedIds.filter(id=>dataRef.current.tasks.some(t=>t.id===id));if(!ids.length){setSelectedColor(index);return;}const chosen=new Set(ids);update({...dataRef.current,tasks:dataRef.current.tasks.map(t=>chosen.has(t.id)?{...t,color}:t)});setMessage(`${ids.length} selected task${ids.length===1?'':'s'} recolored`)};
 const groupSelected=(ids:string[])=>{const current=dataRef.current,chosen=new Set(ids),previous=new Set(current.tasks.filter(t=>chosen.has(t.id)&&t.groupId).map(t=>t.groupId));current.tasks.forEach(t=>{if(t.groupId&&previous.has(t.groupId))chosen.add(t.id)});if(chosen.size<2)return;const groupId=uid();update({...current,tasks:current.tasks.map(t=>chosen.has(t.id)?{...t,groupId}:t)});const selectedGroup=[...chosen];setSelectedIds(selectedGroup);setSelected(selectedGroup.at(-1)||null);setMessage(`${chosen.size} tasks grouped · Drag any one to move all`)};
 const ungroupSelected=(ids:string[])=>{const current=dataRef.current,groupIds=new Set(current.tasks.filter(t=>ids.includes(t.id)&&t.groupId).map(t=>t.groupId));if(!groupIds.size)return;update({...current,tasks:current.tasks.map(t=>t.groupId&&groupIds.has(t.groupId)?{...t,groupId:undefined}:t)});setMessage('Tasks ungrouped · They now move independently')};

 const duplicateSelectedTasks=(ids:string[])=>{
  const current=dataRef.current,duplicates=duplicateTaskSelection(current,ids,uid,local);
  if(!duplicates.newIds.length)return;
  update({...current,tasks:duplicates.tasks,edges:duplicates.edges,tags:duplicates.tags});
  setSelectedIds(duplicates.newIds);
  setSelected(duplicates.newIds.at(-1)||null);
  setSelectedEdge(null);
  setContextMenu(null);
  setMessage(`${duplicates.newIds.length} task${duplicates.newIds.length===1?'':'s'} duplicated · Copies selected · Undo is available`);
 };
 const removeSelected=(ids:string[])=>{const current=dataRef.current,deleted=new Set(ids);update({...current,tasks:current.tasks.filter(t=>!deleted.has(t.id)),edges:current.edges.filter(e=>!deleted.has(e.from)&&!deleted.has(e.to)),tags:(current.tags||[]).filter(t=>!deleted.has(t.taskId||''))});clearSelection();setContextMenu(null);setMessage(`${ids.length} task${ids.length===1?'':'s'} deleted · Undo is available`)};
 useEffect(()=>{taskNotesEditing.current=null;setDurationAnchor('start');if(!edit)return;if(focusTaskNotes.current){focusTaskNotes.current=false;notesInput.current?.focus();return}titleInput.current?.focus();if(edit.title==='Untitled task')titleInput.current?.select()},[edit?.id]);
 const readStore=()=>JSON.parse(localStorage.getItem('vubio-planner-v1')||'null');
 const refresh=async()=>{const b=readStore();setArchives(b?.archives||[]);return b};
 useEffect(()=>{try{const b=readStore();let restoredData:Data={tasks:[],edges:[],questions:[],notes:'',tags:[],quickNotes:[]};if(b){
   // Earlier releases allowed free-floating tags, while later releases attach
   // tags to tasks. Accept both formats without discarding the user's tasks.
   const tags=Array.isArray(b.data?.tags)?b.data.tags.filter((t:Tag)=>t.taskId).map((t:Tag)=>({...t,x:Number.isFinite(t.x)?t.x:0,y:Number.isFinite(t.y)?t.y:80})):[];
   const restored={...b.data,tags};
   if(!validData(restored))throw Error('Saved planner format is incompatible');
   restoredData={...restored,questions:restored.questions.map((q:Question,i:number)=>({...q,at:q.pinned===false?undefined:q.at||local(new Date()),y:q.pinned===false?undefined:q.y??120+i*75,color:q.color||noteColors[i%noteColors.length]}))};setRevision(b.revision||0);setArchives(b.archives||[])
  }
  // Move notes from the former browser-only list into the shared planner data.
  // Retain the old key until the merged local planner has been saved safely.
  let legacy:QuickNote[]=[];
  try{const raw=localStorage.getItem(QUICK_NOTES_STORAGE_KEY);if(raw)legacy=parseQuickNotes(JSON.parse(raw))}catch{}
  setData({...restoredData,quickNotes:mergeQuickNotes(restoredData.quickNotes||[],legacy)});
  setMessage('Saved in this browser')}
  catch(e:any){storageBlocked.current=true;setMessage('NOT SAVED · '+(e?.message||'Cannot read browser storage')+' · Export a backup')}
  setLoaded(true);if(!storageBlocked.current)setDirty(true);
  const timer=setInterval(()=>{setNow(new Date());try{const s=readStore();if(s&&s.activeWeek!==local(monday(new Date())).slice(0,10))setDirty(true)}catch{}},30000);return()=>clearInterval(timer)},[]);
 useLayoutEffect(()=>{
  if(!scroll.current)return;
  if(zoomAnchor.current){
   const anchor=zoomAnchor.current;
   scroll.current.scrollLeft=anchoredScrollLeft(anchor.contentX,anchor.cursorX,anchor.fromZoom,zoom);
   zoomAnchor.current=null;
   return;
  }
  const offset=Math.round((day(shownFrom).getTime()-origin.getTime())/86400000);
  scroll.current.scrollLeft=Math.max(0,offset*dayW);
 },[week,focusDate,view,night,zoom,loaded,viewport]);
 useLayoutEffect(()=>{
  if(!scroll.current||!verticalZoomAnchor.current)return;
  const anchor=verticalZoomAnchor.current;
  scroll.current.scrollTop=anchoredScrollTop(anchor.contentY,anchor.cursorY,anchor.fromZoom,verticalZoom);
  verticalZoomAnchor.current=null;
 },[verticalZoom]);
 useEffect(()=>{if(loaded&&scroll.current)scroll.current.scrollTop=verticalPad*verticalZoom},[loaded,focusMode,viewportHeight]);
 const shiftRange=(direction:number)=>{if(view==='week'){setWeek(addDays(week,7*direction));return;}const next=addDays(focusDate,(view==='three'?3:1)*direction);setFocusDate(next);setWeek(monday(next))};
 const quickWeek=(offset:number)=>{const today=day(new Date());setView('week');setWeek(addDays(monday(today),offset*7));setFocusDate(today)};
 const changeView=(next:'week'|'three'|'day')=>{setView(next);if(next!=='week'){const today=day(new Date());setFocusDate(today);setWeek(monday(today))}};
 const centerToday=()=>{const today=day(new Date());setFocusDate(today);setWeek(monday(today))};
 const resetView=()=>{const today=day(new Date());centerToday();setView('week');setZoom(1);setVerticalZoom(1);setTimeout(()=>{if(!scroll.current)return;scroll.current.scrollLeft=bufferDays*viewport/visibleDayCount('week');scroll.current.scrollTop=verticalPad},50)};
 const snapshotHTML=()=>recordHTML(dataRef.current,week);
 const save=(snapshot?:string):boolean=>{
  if(storageBlocked.current){setMessage('NOT SAVED · Stored planner could not be read safely · Export a backup');return false;}
  if(saving.current)return false;
  saving.current=true;
  try{
   const existing=readStore(),todayWeek=local(monday(new Date())).slice(0,10),records=[...(existing?.archives||[])];
   let conflict=false;
   if(existing&&existing.revision!==revision){
    conflict=true;
    records.unshift({id:'concurrent-'+uid(),week:existing.activeWeek||todayWeek,label:'Preserved from another open tab',created:new Date().toISOString(),data:structuredClone(existing.data),html:recordHTML(existing.data,new Date((existing.activeWeek||todayWeek)+'T00:00'))});
   }
   const oldWeek=existing?.activeWeek;
   if(oldWeek&&oldWeek!==todayWeek&&!records.some(a=>a.id==='auto-'+oldWeek))records.unshift({id:'auto-'+oldWeek,week:oldWeek,label:'Automatic weekly snapshot',created:new Date().toISOString(),data:structuredClone(existing.data),html:recordHTML(existing.data,new Date(oldWeek+'T00:00'))});
   const current=structuredClone(dataRef.current);
   if(!validData(current))throw Error('Planner contains a field that cannot be saved');
   const html=recordHTML(current,week);
   if(snapshot)records.unshift({id:uid(),week:local(week).slice(0,10),label:snapshot,created:new Date().toISOString(),data:structuredClone(current),html});
   const next={version:1,data:current,revision:(existing?.revision||0)+1,activeWeek:todayWeek,archives:records,lastHTML:html};
   localStorage.setItem('vubio-planner-v1',JSON.stringify(next));
   // The synced database now contains the imported notes. Only remove the
   // legacy local copy after this browser save succeeded and IDs all match.
   try{
    const raw=localStorage.getItem(QUICK_NOTES_STORAGE_KEY);
    if(raw&&parseQuickNotes(JSON.parse(raw)).every(note=>current.quickNotes?.some(saved=>saved.id===note.id)))localStorage.removeItem(QUICK_NOTES_STORAGE_KEY);
   }catch{}
   setRevision(next.revision);setArchives(records);setDirty(false);
   setMessage(conflict?'Saved · another tab’s prior version preserved in Weekly archive':snapshot?'Snapshot and database saved':'Saved in this browser');
   return true;
  }catch(e:any){setMessage('NOT SAVED · '+(e.message||'Browser storage failure')+' · Export a backup');return false}
  finally{saving.current=false}
 };
 useEffect(()=>{if(!loaded||!dirty)return;const timer=setTimeout(()=>save(),250);return()=>clearTimeout(timer)},[data,loaded,dirty,revision]);
 useEffect(()=>{
  const flush=(e?:BeforeUnloadEvent)=>{if(!dirty)return;const ok=save();if(!ok&&e){e.preventDefault();e.returnValue='Changes are not saved'}};
  const before=(e:BeforeUnloadEvent)=>flush(e);
  const visibility=()=>{if(document.visibilityState==='hidden')flush()};
  window.addEventListener('beforeunload',before);document.addEventListener('visibilitychange',visibility);
  return()=>{window.removeEventListener('beforeunload',before);document.removeEventListener('visibilitychange',visibility)}
 },[dirty,revision,data]);
 const resetTestDatabase=()=>{
  if(!confirm('Delete this planner\'s browser test database and start fresh? All tasks and snapshots in this browser will be discarded.'))return;
  try{
   localStorage.removeItem('vubio-planner-v1');
   storageBlocked.current=false;
   undo.current=[];setUndoCount(0);
   setData({tasks:[],edges:[],questions:[],notes:'',tags:[],quickNotes:[]});
   setArchives([]);setRevision(0);setSelected(null);setSelectedEdge(null);
   setMessage('Test database cleared · saving fresh planner');setDirty(true);
  }catch(e:any){setMessage('NOT SAVED · Unable to clear browser data: '+(e?.message||'unknown error'))}
 };
 const blocked=new Set<string>();const walk=(id:string,seen=new Set<string>())=>{if(seen.has(id))return;seen.add(id);data.edges.filter(e=>e.from===id).forEach(e=>{blocked.add(e.to);walk(e.to,seen)})};data.tasks.filter(t=>['Failed','Stopped'].includes(t.status)).forEach(t=>walk(t.id));
 const groups=()=>{if(filterMode==='priority')return [1,2,3,4,5].map(n=>({id:'priority-'+n,name:`P${n} · ${priorityNames[n]}`,ids:data.tasks.filter(t=>!t.badgeTag&&priorityNumber(t.priority)===n).map(t=>t.id),color:n===1?'#a62b39':n===2?'#dc7934':'#708775'})).concat([{id:'priority-custom',name:'Custom labels',ids:data.tasks.filter(t=>t.badgeTag).map(t=>t.id),color:'#627b96'}]).filter(g=>g.ids.length);if(filterMode==='tags'){const attached=(data.tags||[]).filter(t=>t.taskId).map(t=>({id:t.taskId!,text:t.text.trim(),color:t.color}));const tags=[...attached,...data.tasks.flatMap(t=>t.badgeTag?[{id:t.id,text:t.badgeTag.text,color:t.badgeTag.color}]:[])];return [...new Set(tags.map(t=>t.text))].filter(Boolean).map(label=>({id:'tag-'+label,name:label,ids:[...new Set(tags.filter(t=>t.text===label).map(t=>t.id))],color:tags.find(t=>t.text===label)!.color})).concat([{id:'untagged',name:'Untagged',ids:data.tasks.filter(t=>!tags.some(tag=>tag.id===t.id)).map(t=>t.id),color:'#a0aaa0'}])}if(filterMode==='colors')return [...new Set(data.tasks.map(t=>t.color.toLowerCase()))].map(c=>({id:c,name:`Color ${c.toUpperCase()}`,ids:data.tasks.filter(t=>t.color.toLowerCase()===c).map(t=>t.id),color:c}));if(filterMode==='items')return data.tasks.map(t=>({id:t.id,name:t.title,ids:[t.id],color:t.color}));if(filterMode==='projects')return [...new Set(data.tasks.map(t=>projectName(t.project)))].sort((a,b)=>a?b?a.localeCompare(b):-1:1).map(p=>({id:p||'unassigned-project',name:p||'No project',ids:data.tasks.filter(t=>projectName(t.project)===p).map(t=>t.id),color:p?projectBadgeColor(p):'#a0aaa0'}));const seen=new Set<string>();return data.tasks.flatMap(t=>{if(seen.has(t.id))return [];const ids=[t.id];seen.add(t.id);for(let i=0;i<ids.length;i++)data.edges.filter(e=>e.from===ids[i]||e.to===ids[i]).forEach(e=>{const id=e.from===ids[i]?e.to:e.from;if(!seen.has(id)){seen.add(id);ids.push(id)}});return [{id:t.id,name:t.title,ids,color:t.color}]})};
 const visible=data.tasks.filter(t=>taskVisibleOnCanvas(t,hidden,unfinishedOnly));
 const titleModeFor=(t:Task,width:number)=>taskTitleMode({width,height:screenHeight(t.height),title:t.title,hasProject:!!projectName(t.project),checklistCount:t.checklist.length});
 const compactPositions=new Map(placeCompactTitles(visible.map(t=>{const start=x(new Date(t.start)),end=x(new Date(new Date(t.start).getTime()+t.duration*60000)),width=Math.max(8,end-start);return {id:t.id,x:start,y:screenY(t.y),width,height:screenHeight(t.height),title:t.title,layout:titleModeFor(t,width),hasProject:!!projectName(t.project),checklistCount:t.checklist.length}})).map(label=>[label.id,label]));
 // Flush a pending note save on leaving the field or closing the dialog.
 const finishTaskNotes=()=>{
  if(taskNotesEditing.current!==null&&dirty)save();
  taskNotesEditing.current=null;
 };
 const closeTaskEditor=()=>{finishTaskNotes();setEdit(null)};
 const saveTaskDetails=(draft:Task)=>{
  finishTaskNotes();
  const normalized={...draft,project:projectName(draft.project)};
  const current=dataRef.current.tasks.find(t=>t.id===draft.id);
  if(current&&JSON.stringify(current)!==JSON.stringify(normalized))patch(draft.id,normalized);
  setEdit(null);
 };
 const saveNow=()=>{if(save())setGithubSaveRequest(value=>value+1)};
 const tagSuggestions=[...starterTags,...(data.tags||[]).filter(t=>t.taskId&&!starterTags.some(s=>s.text.toLowerCase()===t.text.trim().toLowerCase())).map(t=>({text:t.text.trim(),color:t.color}))].filter((t,i,a)=>t.text&&a.findIndex(s=>s.text.toLowerCase()===t.text.toLowerCase())===i);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{
  const target=e.target as HTMLElement;
  // Native text undo belongs to the focused editor, and the diagram has its own history.
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.shiftKey&&!e.altKey){
   if(target?.closest('input,textarea,select,[contenteditable="true"],.dg-overlay')||
      document.querySelector('.dg-overlay')||edit||noteEdit||tagEdit||badgeEdit||timeBlockEdit||archiveView||history||help||dailyOpen)return;
   e.preventDefault();performUndo();return;
  }
  if(target?.closest('input,textarea,select,[contenteditable="true"]'))return;
  if(edit||noteEdit||tagEdit||badgeEdit||timeBlockEdit||archiveView||history||help||dailyOpen||contextMenu||e.altKey||e.ctrlKey||e.metaKey)return;
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
   // Respect input, menu, diagram and panel controls; an empty selection
   // leaves the normal browser/canvas arrow scrolling untouched.
   if(e.defaultPrevented||e.shiftKey||contextMenu||checklistOpen||inlineTitle||drawing||marquee||linkPreview||
      document.querySelector('.dg-overlay,.overlay')||target?.closest('[role="separator"],[role="dialog"],[role="menu"]'))return;
   const current=dataRef.current;
   const chosen=new Set(selectedIds.length?selectedIds:selected?[selected]:[]);
   const ids=current.tasks.filter(t=>chosen.has(t.id)&&taskVisibleOnCanvas(t,hidden,unfinishedOnly)).map(t=>t.id);
   if(!ids.length)return;
   e.preventDefault();
   const tasks=nudgeTaskSelection(current.tasks,ids,e.key,Math.max(-50000,12-verticalPad),(height-80)/verticalZoom-verticalPad-12,local);
   if(tasks!==current.tasks)update({...current,tasks});
   return;
  }
  if(e.key==='Delete'||e.key==='Backspace'){
   if(selectedEdge){e.preventDefault();update({...dataRef.current,edges:dataRef.current.edges.filter(edge=>edge.id!==selectedEdge)});setSelectedEdge(null);setMessage('Connection deleted · Undo is available');return;}
   const ids=selectedIds.length?selectedIds:selected?[selected]:[];
   if(ids.length){e.preventDefault();removeSelected(ids);return;}
  }
  if(!selected||e.shiftKey||!/[1-5]/.test(e.key)||e.key.length!==1)return;
  const ids=selectedIds.length?selectedIds:[selected];
  if(!ids.some(id=>dataRef.current.tasks.some(t=>t.id===id)))return;
  e.preventDefault();update({...dataRef.current,tasks:setTaskBadge(dataRef.current.tasks,ids,null,e.key)});setMessage(`Priority P${e.key} · ${priorityNames[Number(e.key)]}`);
 };window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[selected,selectedIds,selectedEdge,edit,noteEdit,tagEdit,badgeEdit,timeBlockEdit,archiveView,history,help,dailyOpen,contextMenu,checklistOpen,inlineTitle,drawing,marquee,linkPreview,hidden,unfinishedOnly,verticalPad,height,verticalZoom]);

 const startBottomResize=(e:React.PointerEvent<HTMLDivElement>)=>{
  if(e.button!==0||!bottomPanelRef.current)return;
  e.preventDefault();e.stopPropagation();
  const startHeight=bottomPanelRef.current.getBoundingClientRect().height;
  const startY=e.clientY,pointerId=e.pointerId;
  const maxHeight=()=>Math.max(100,Math.min(window.innerHeight*.72,window.innerHeight-190));
  const resizeTo=(next:number)=>setBottomPanelHeight(Math.round(Math.max(76,Math.min(maxHeight(),next))));
  const move=(ev:PointerEvent)=>{if(ev.pointerId===pointerId)resizeTo(startHeight+startY-ev.clientY)};
  const done=(ev:PointerEvent)=>{if(ev.pointerId!==pointerId)return;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',done);window.removeEventListener('pointercancel',done)};
  window.addEventListener('pointermove',move);
  window.addEventListener('pointerup',done);
  window.addEventListener('pointercancel',done);
 };
 const keyboardBottomResize=(e:React.KeyboardEvent<HTMLDivElement>)=>{
  if(e.key==='Home'){e.preventDefault();setBottomPanelHeight(null);return;}
  if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
  e.preventDefault();
  const actual=bottomPanelRef.current?.getBoundingClientRect().height||135;
  setBottomPanelHeight(Math.round(Math.max(76,Math.min(Math.max(100,Math.min(window.innerHeight*.72,window.innerHeight-190)),actual+(e.key==='ArrowUp'?24:-24)))));
 };
 const marqueePointerDown=(e:React.PointerEvent<HTMLDivElement>)=>{
  if(e.button!==2||!scroll.current||!canvas.current)return;
  const viewportRect=scroll.current.getBoundingClientRect(),canvasRect=canvas.current.getBoundingClientRect();
  if(e.clientX<viewportRect.left||e.clientX>viewportRect.right||e.clientY<Math.max(viewportRect.top+80,canvasRect.top+80)||e.clientY>viewportRect.bottom)return;
  e.preventDefault();e.stopPropagation();
  const pointerId=e.pointerId,startClientX=e.clientX,startClientY=e.clientY;
  const startX=e.clientX-canvasRect.left,startY=e.clientY-canvasRect.top;
  const previous=[...selectedIds],additive=e.shiftKey;
  let dragged=false;
  rightPanMoved.current=false;
  const updateMarquee=(clientX:number,clientY:number)=>{
   const root=canvas.current,viewport=scroll.current;if(!root||!viewport)return 0;
   const view=viewport.getBoundingClientRect(),cr=root.getBoundingClientRect();
   const cx=Math.max(view.left,Math.min(view.right,clientX)),cy=Math.max(view.top+80,Math.min(view.bottom,clientY));
   const bounds=marqueeBounds(startX,startY,cx-cr.left,cy-cr.top);
   const hits=Array.from(root.querySelectorAll<HTMLElement>('.task[data-task-id]')).filter(element=>{
    const r=element.getBoundingClientRect();
    return marqueeOverlaps(bounds,{left:r.left-cr.left,top:r.top-cr.top,right:r.right-cr.left,bottom:r.bottom-cr.top});
   }).map(element=>element.dataset.taskId).filter((id):id is string=>!!id);
   const ids=combineMarqueeSelection(previous,hits,additive);
   setSelectedIds(ids);setSelected(ids.at(-1)||null);setSelectedEdge(null);
   setMarquee({left:bounds.left,top:bounds.top,width:bounds.right-bounds.left,height:bounds.bottom-bounds.top,count:ids.length});
   return ids.length;
  };
  const move=(event:PointerEvent)=>{
   if(event.pointerId!==pointerId)return;
   if(!dragged&&Math.hypot(event.clientX-startClientX,event.clientY-startClientY)<6)return;
   dragged=true;rightPanMoved.current=true;setContextMenu(null);
   updateMarquee(event.clientX,event.clientY);
  };
  const cleanup=()=>{
   window.removeEventListener('pointermove',move);
   window.removeEventListener('pointerup',finish);
   window.removeEventListener('pointercancel',cancel);
  };
  const finish=(event:PointerEvent)=>{
   if(event.pointerId!==pointerId)return;
   cleanup();
   if(dragged){
    const count=updateMarquee(event.clientX,event.clientY);
    setMessage(count+' task'+(count===1?'':'s')+' selected · Right-click to act on selection');
   }
   setMarquee(null);
  };
  const cancel=(event:PointerEvent)=>{
   if(event.pointerId!==pointerId)return;
   cleanup();setMarquee(null);
   if(dragged){setSelectedIds(previous);setSelected(previous.at(-1)||null);}
   rightPanMoved.current=false;
  };
  window.addEventListener('pointermove',move);
  window.addEventListener('pointerup',finish);
  window.addEventListener('pointercancel',cancel);
 };
 const showContextMenu=(e:React.MouseEvent)=>{
  e.preventDefault();e.stopPropagation();
  if(rightPanMoved.current){rightPanMoved.current=false;return;}
  const target=e.target as Element;
  const badge=!!target.closest('.priority-mark');
  const edgeId=target.closest('[data-edge-id]')?.getAttribute('data-edge-id')||undefined;
  const taskId=edgeId?undefined:target.closest('[data-task-id]')?.getAttribute('data-task-id')||undefined;
  const task=dataRef.current.tasks.find(t=>t.id===taskId);
  if(edgeId){setSelectedEdge(edgeId);setSelected(null);setSelectedIds([])}
  if(task&&!selectedIds.includes(task.id))selectTask(task.id);
  const rect=canvas.current?.getBoundingClientRect(),canvasX=e.clientX-(rect?.left||0),canvasY=logicalY(e.clientY-(rect?.top||0));
  setContextMenu({x:Math.max(6,Math.min(e.clientX,window.innerWidth-235)),y:Math.max(6,Math.min(e.clientY,window.innerHeight-390)),taskId:task?.id,edgeId,badge,at:task?new Date(task.start):fromX(canvasX),canvasY:task?task.y+task.height+18:canvasY});
 };
 useEffect(()=>{
  if(!contextMenu)return;
  const closeOutside=(e:PointerEvent)=>{if(!(e.target as HTMLElement).closest('.canvas-context-menu'))setContextMenu(null)};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setContextMenu(null)};
  window.addEventListener('pointerdown',closeOutside);window.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('pointerdown',closeOutside);window.removeEventListener('keydown',escape)};
 },[contextMenu]);
 const create=(start=fromX((scroll.current?.scrollLeft||bufferDays*dayW)+80),y=100,duration=60,height=66)=>{const t:Task={id:uid(),title:'Untitled task',start:local(start),duration,y,height,color:colors[selectedColor],project:'',priority:'Normal',status:'Planned',prep:0,notes:'',checklist:[],floating:true};update({...dataRef.current,tasks:[...dataRef.current.tasks,t]});selectTask(t.id);setSelectedColor(i=>(i+1)%colors.length);setEdit(t)};
 const drawOnRuler=(e:React.PointerEvent<HTMLDivElement>)=>{
  if(e.button!==0||!canvas.current||(e.target as HTMLElement).closest('button,.time-block-chip'))return;
  const sx=e.clientX-canvas.current.getBoundingClientRect().left;
  let latest={x:sx,w:0},moved=false;
  const move=(ev:PointerEvent)=>{
   if(!canvas.current)return;
   const ex=Math.max(0,Math.min(width,ev.clientX-canvas.current.getBoundingClientRect().left));
   if(Math.abs(ex-sx)<7)return;
   moved=true;latest={x:Math.min(sx,ex),w:Math.abs(ex-sx)};setTimeBlockPreview(latest);
  };
  const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);setTimeBlockPreview(null)};
  const up=()=>{
   stop();if(!moved||latest.w<8)return;
   const start=fromX(latest.x),rawEnd=fromX(latest.x+latest.w);
   const end=rawEnd>start?rawEnd:new Date(start.getTime()+15*60000);
   const block:TimeBlock={id:uid(),title:'Untitled time block',start:local(start),end:local(end),color:'#7666b3',notes:''};
   update({...dataRef.current,timeBlocks:[...(dataRef.current.timeBlocks||[]),block]});
   clearSelection();setTimeBlockEdit(block);setMessage('Reserved time added · Name it and save');
  };
  const cancel=()=>stop();
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);
 };
 const insertTaskOnEdge=(edgeId:string,at:Date,canvasY:number)=>{
  const current=dataRef.current,edge=current.edges.find(e=>e.id===edgeId),source=current.tasks.find(t=>t.id===edge?.from),target=current.tasks.find(t=>t.id===edge?.to);
  if(!edge||!source||!target){setMessage('That connection is no longer available');setContextMenu(null);return}
  const task:Task={id:uid(),title:'Untitled task',start:local(at),duration:60,y:Math.max(12-verticalPad,canvasY-33),height:66,color:source.color,project:'',priority:'Normal',status:'Planned',prep:0,notes:'',checklist:[],floating:true};
  update({...current,tasks:[...current.tasks,task],edges:splitConnection(current.edges,edgeId,task.id,uid(),uid())});
  selectTask(task.id);setContextMenu(null);setEdit(task);setMessage('Task inserted between '+source.title+' and '+target.title);
 };
 const makeNote=(text='',at=fromX((scroll.current?.scrollLeft||bufferDays*dayW)+viewport*.48),y=logicalY((scroll.current?.scrollTop??verticalPad*verticalZoom)+viewportHeight*.35))=>({id:uid(),text,done:false,at:local(at),y:Math.max(12-verticalPad,y),color:noteColors[dataRef.current.questions.length%noteColors.length]});
 const makeUnpinnedNote=(text:string):Question=>({id:uid(),text,done:false,pinned:false,color:noteColors[dataRef.current.questions.length%noteColors.length]});
 const saveNote=(note:Question)=>{if(!note.text.trim())return;const normalized={...note,text:note.text.trim(),at:note.pinned===false?undefined:note.at||local(new Date()),y:note.pinned===false?undefined:note.y??140,color:note.color||noteColors[0]};const exists=dataRef.current.questions.some(q=>q.id===note.id);update({...dataRef.current,questions:exists?dataRef.current.questions.map(q=>q.id===note.id?normalized:q):[...dataRef.current.questions,normalized]});setNoteEdit(null)};
 const showNote=(note:Question)=>{if(note.pinned===false){setNoteEdit({...note});return}if(!note.at)return;const d=new Date(note.at);setFocusDate(day(d));setWeek(monday(d));setPanel('discuss');setTimeout(()=>{if(scroll.current){const h=d.getHours()+d.getMinutes()/60;const left=(bufferDays*hours+((d.getDay()+6)%7)*hours+(night?h:Math.max(0,h-7)))*px;scroll.current.scrollLeft=Math.max(0,left-viewport*.4);scroll.current.scrollTop=Math.max(0,screenY(note.y||0)-80-viewportHeight*.25)}},60)};
 const moveNote=(e:React.PointerEvent,note:Question)=>{
  if(e.button!==0)return;e.stopPropagation();clearNoteHover();noteDragged.current=null;
  const original=dataRef.current,sx=e.clientX,sy=e.clientY,startX=x(new Date(note.at||local(new Date()))),startY=note.y||0;
  let moved=false;
  const move=(ev:PointerEvent)=>{const dx=ev.clientX-sx,dy=ev.clientY-sy;if(Math.abs(dx)+Math.abs(dy)<4)return;moved=true;const at=local(fromX(startX+dx));const y=Math.max(12-verticalPad,startY+fromCanvasDeltaY(dy,verticalZoom));setData({...original,questions:original.questions.map(q=>q.id===note.id?{...q,at,y}:q)})};
  const finish=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);if(moved){noteDragged.current=note.id;recordUndo(original);setDirty(true)}};
  const cancel=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);setData(original)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);
 };
 const drawOnCanvas=(e:React.PointerEvent<HTMLDivElement>)=>{
  if(e.button!==0||e.target!==canvas.current||!canvas.current||e.clientY-canvas.current.getBoundingClientRect().top<80)return;
  clearSelection();setContextMenu(null);
  const rect=canvas.current.getBoundingClientRect(),sx=e.clientX-rect.left,sy=e.clientY-rect.top;
  if(noteMode){e.preventDefault();setNoteMode(false);setNoteEdit(makeNote('',fromX(sx),logicalY(sy)));return;}
  if(tagMode)return;
  let latest={x:sx,y:sy,w:0,h:0},moved=false;
  const move=(ev:PointerEvent)=>{const ex=ev.clientX-rect.left,ey=Math.max(80,ev.clientY-rect.top);
   if(Math.abs(ex-sx)+Math.abs(ey-sy)<7)return;
   moved=true;latest={x:Math.min(sx,ex),y:Math.min(sy,ey),w:Math.abs(ex-sx),h:Math.abs(ey-sy)};setDrawing({...latest});};
  const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);setDrawing(null);
   if(moved&&latest.w>=8){const start=fromX(latest.x),end=fromX(latest.x+latest.w);const length=Math.max(15,Math.round((end.getTime()-start.getTime())/60000/15)*15);create(start,Math.max(12-verticalPad,logicalY(latest.y)),length,Math.max(44,latest.h/verticalZoom));}};
  const cancel=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);setDrawing(null)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);
 };
 const linkByDrag=(e:React.PointerEvent,t:Task)=>{
  e.stopPropagation();e.preventDefault();selectTask(t.id);
  const startX=x(new Date(new Date(t.start).getTime()+t.duration*60000)),startY=screenY(t.y)+screenHeight(t.height)/2;
  const updatePreview=(ev:PointerEvent)=>{if(!canvas.current)return;const r=canvas.current.getBoundingClientRect();setLinkPreview({from:t.id,toX:ev.clientX-r.left,toY:ev.clientY-r.top})};
  const finish=(ev:PointerEvent)=>{window.removeEventListener('pointermove',updatePreview);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);setLinkPreview(null);
   const target=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-task-id]');const id=target?.getAttribute('data-task-id');
   if(!id||id===t.id)return;
   const current=dataRef.current;if(reaches(current.edges,id,t.id)){setMessage('That connection would create a cycle.');return;}
   if(current.edges.some(a=>a.from===t.id&&a.to===id))return;
   const tasks=ev.shiftKey?current.tasks.map(a=>a.id===id?{...a,color:t.color}:a):current.tasks;
   update({...current,tasks,edges:[...current.edges,{id:uid(),from:t.id,to:id,dashed}]});
  };
  const cancel=()=>{window.removeEventListener('pointermove',updatePreview);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);setLinkPreview(null)};
  setLinkPreview({from:t.id,toX:startX,toY:startY});window.addEventListener('pointermove',updatePreview);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);
 };
 const gesture=(e:React.PointerEvent,t:Task,mode:string)=>{
  if(e.button!==0)return;
  if(noteMode&&canvas.current){e.stopPropagation();e.preventDefault();const r=canvas.current.getBoundingClientRect();setNoteMode(false);setNoteEdit(makeNote('',fromX(e.clientX-r.left),logicalY(e.clientY-r.top)));return;}
  if(tagMode){e.stopPropagation();e.preventDefault();const tag:Tag={id:uid(),taskId:t.id,x:0,y:0,text:'',color:colors[selectedColor],shape:'flag'};selectTask(t.id);setTagMode(false);setTagEdit(tag);return;}
  if(e.altKey&&mode==='move'){linkByDrag(e,t);return;}
  const shiftSelecting=e.shiftKey&&mode==='prep'&&!!(e.currentTarget as HTMLElement).closest('[data-task-id]');
  const preservedMultiple=mode==='move'&&selectedIds.length>1&&selectedIds.includes(t.id);
  e.stopPropagation();if(!shiftSelecting){if(preservedMultiple){setSelected(t.id);setSelectedEdge(null)}else selectTask(t.id)}
  if(linkFrom){
   if(reaches(data.edges,t.id,linkFrom)){setLinkFrom(null);setMessage('A connection cannot loop back to an earlier task.');return;}
   if(linkFrom!==t.id&&!data.edges.some(a=>a.from===linkFrom&&a.to===t.id))update({...data,edges:[...data.edges,{id:uid(),from:linkFrom,to:t.id,dashed}]});
   setLinkFrom(null);return;
  }
  const sx=e.clientX,sy=e.clientY,original=dataRef.current;
  const movingBase=new Set(mode==='move'&&selectedIds.length>1&&selectedIds.includes(t.id)?selectedIds:[t.id]);
  const movingIds=new Set(groupMovementIds(original.tasks,[...movingBase]));
  const movingTasks=original.tasks.filter(a=>movingIds.has(a.id));
  const highestBottom=Math.max(...movingTasks.map(a=>a.y+a.height));
  let pointerX=sx,pointerY=sy,pointerCtrl=e.ctrlKey,scrollTravel=0;
  let moved=false;
  const dragTo=(clientX:number,clientY:number,ctrlKey:boolean)=>{
   const dx=clientX-sx,dy=fromCanvasDeltaY(clientY-sy+scrollTravel,verticalZoom);
   if(Math.abs(dx)+Math.abs(dy)<4)return;
   moved=true;
   let p:Partial<Task>={};
   if(mode==='move'){
    const proposed=fromX(x(new Date(t.start))+dx);
    const start=ctrlKey?snapHalfHour(proposed):proposed;
    p={start:local(start)};
    setSnapPreview(ctrlKey?start:null);
   }
   if(mode==='duration')p={duration:Math.max(15,Math.round((fromX(x(new Date(new Date(t.start).getTime()+t.duration*60000))+dx).getTime()-new Date(t.start).getTime())/60000/15)*15)};
   if(mode==='diagonal')p={duration:Math.max(15,Math.round((fromX(x(new Date(new Date(t.start).getTime()+t.duration*60000))+dx).getTime()-new Date(t.start).getTime())/60000/15)*15),height:Math.max(44,t.height+dy)};
   if(mode==='corner-nw'||mode==='corner-ne'||mode==='corner-sw'){
    const fromLeft=mode!=='corner-ne',fromTop=mode!=='corner-sw';
    if(fromLeft){const end=new Date(new Date(t.start).getTime()+t.duration*60000),candidate=fromX(x(new Date(t.start))+dx),latest=new Date(end.getTime()-15*60000),start=candidate>latest?latest:candidate;p.start=local(start);p.duration=Math.max(15,Math.round((end.getTime()-start.getTime())/60000/15)*15)}
    else p.duration=Math.max(15,Math.round((fromX(x(new Date(new Date(t.start).getTime()+t.duration*60000))+dx).getTime()-new Date(t.start).getTime())/60000/15)*15);
    if(fromTop){const nextY=Math.max(12-verticalPad,Math.min(t.y+t.height-44,t.y+dy));p.y=nextY;p.height=t.height+t.y-nextY}else p.height=Math.max(44,t.height+dy);
   }
   if(mode==='height')p={height:Math.max(44,t.height+dy)};
   if(mode==='prep')p={prep:Math.max(0,Math.round((t.prep-dx/px*60)/15)*15)};
   if(mode==='move'){
    const delta=new Date(p.start||t.start).getTime()-new Date(t.start).getTime();
    // Guard the ACTUAL canvas edges, not the current viewport. The upper and
    // lower margins are scrollable, and edge-scrolling follows a dragging hand.
    // Apply the same offset to every selected/grouped item to preserve spacing.
    const minimumDy=boundedGroupDragY(original.tasks,movingIds,dy,12-verticalPad);
    const maxDy=(height-80)/verticalZoom-verticalPad-12-highestBottom;
    const sharedDy=Math.min(maxDy,minimumDy);
    setData({...original,tasks:original.tasks.map(a=>movingIds.has(a.id)?{...a,start:local(new Date(new Date(a.start).getTime()+delta)),y:a.y+sharedDy}:a)});
   }else setData({...original,tasks:original.tasks.map(a=>a.id===t.id?{...a,...p}:a)});
  };
  const move=(ev:PointerEvent)=>{pointerX=ev.clientX;pointerY=ev.clientY;pointerCtrl=ev.ctrlKey;dragTo(pointerX,pointerY,pointerCtrl)};
  // Continue scrolling when the pointer is held near the top/bottom while
  // dragging. Include scroll distance in the task displacement so the group
  // follows the pointer as new vertical canvas space comes into view.
  const scrollTimer=mode==='move'?window.setInterval(()=>{
   if(!moved||!scroll.current)return;
   const viewport=scroll.current,r=viewport.getBoundingClientRect();
   const speed=verticalEdgeScrollSpeed(pointerY,r.top+80,r.bottom);
   if(!speed)return;
   const previous=viewport.scrollTop;
   viewport.scrollTop+=speed;
   const distance=viewport.scrollTop-previous;
   if(distance){scrollTravel+=distance;dragTo(pointerX,pointerY,pointerCtrl)};
  },24):null;
  const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);if(scrollTimer!==null)clearInterval(scrollTimer);setSnapPreview(null)};
  const finish=()=>{stop();if(moved){recordUndo(original);setDirty(true)}else if(shiftSelecting)selectTask(t.id,true);else if(preservedMultiple)selectTask(t.id)};
  const cancel=()=>{stop();setData(original)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);
 };
 function jump(t:Task){setFocusDate(day(new Date(t.start)));setWeek(monday(new Date(t.start)));setHidden(h=>h.filter(id=>id!==t.id));selectTask(t.id);setSearch('');setTimeout(()=>{if(scroll.current){const d=new Date(t.start);scroll.current.scrollLeft=(bufferDays*hours+((d.getDay()+6)%7)*hours+(night?d.getHours()+d.getMinutes()/60:Math.max(0,d.getHours()+d.getMinutes()/60-7)))*px-100;scroll.current.scrollTop=Math.max(0,screenY(t.y)-80-100)}},80)}
 const remove=(id:string)=>{removeSelected([id]);setEdit(null)};
 const contextTask=data.tasks.find(t=>t.id===contextMenu?.taskId);
 const contextEdge=data.edges.find(e=>e.id===contextMenu?.edgeId);
 const contextSource=data.tasks.find(t=>t.id===contextEdge?.from),contextTarget=data.tasks.find(t=>t.id===contextEdge?.to);
 const checklistTask=data.tasks.find(t=>t.id===checklistOpen?.id);
 const contextSelection=contextTask?badgeSelectionIds(contextTask.id,selectedIds):[];
 const canUngroup=contextSelection.some(id=>!!data.tasks.find(t=>t.id===id)?.groupId);

 const makeDiagram=(ids:string[])=>{
  const selectedSet=new Set(ids);
  const current=dataRef.current;
  const selectedTasks=current.tasks.filter(t=>selectedSet.has(t.id)).map(t=>({
   id:t.id,title:t.title,start:t.start,duration:t.duration,y:t.y
  }));
  const selectedConnections=current.edges.filter(e=>selectedSet.has(e.from)&&selectedSet.has(e.to)).map(e=>({
   from:e.from,to:e.to,dashed:e.dashed
  }));
  setContextMenu(null);
  if(!selectedTasks.length)return;
  const editor=(window as typeof window&{VubioDiagramEditor?:{open:(selection:{tasks:typeof selectedTasks,edges:typeof selectedConnections})=>void}}).VubioDiagramEditor;
  if(!editor){setMessage('Diagram editor unavailable. Reload the planner and try again.');return;}
  editor.open({tasks:selectedTasks,edges:selectedConnections});
 };
 const openTaskTag=(task:Task)=>{setTagEdit({id:uid(),taskId:task.id,x:0,y:0,text:'',color:colors[selectedColor],shape:'flag'});setContextMenu(null)};
 return <div className={"app"+(focusMode?" focus-mode":"")+(focusMode&&!focusControls?" focus-controls-hidden":"")}><aside className="sidebar"><div className="brand"><div className="brand-icon"><FlaskConical size={22}/></div><span>vubio<span className="brand-dot">.</span><small>EXPERIMENT PLANNER</small></span></div><div className="workspace">YOUR WORKSPACE <span>↗</span></div><button className="nav active" onClick={()=>setHistory(false)}><CalendarDays size={17}/> Timeline <span className="pill">{data.tasks.length}</span></button><button className="nav" onClick={()=>setHistory(true)}><Archive size={17}/> Weekly archive <span className="pill">{archives.length}</span></button><button className="nav daily-nav" onClick={()=>setDailyOpen(true)}><CalendarDays size={17}/> Daily schedule <span className="pill">24h</span></button><div className="section-label">SHOW ON TIMELINE <SlidersHorizontal size={13}/></div><select className="filter-select" value={filterMode} onChange={e=>setFilterMode(e.target.value)}><option value="projects">By project</option><option value="connected">By connected sequence</option><option value="items">Individual items</option><option value="colors">By color</option><option value="priority">By priority</option><option value="tags">By tag</option></select><div className="filter-actions"><button onClick={()=>setHidden([])}>Select all</button><button onClick={()=>setHidden(data.tasks.map(t=>t.id))}>Clear</button></div><div className="filters">{groups().map(g=><label key={g.id}><input type="checkbox" checked={g.ids.some(id=>!hidden.includes(id))} onChange={e=>setHidden(e.target.checked?hidden.filter(id=>!g.ids.includes(id)):[...new Set([...hidden,...g.ids])])}/><i style={{background:g.color}}/><span>{g.name}</span><small>{g.ids.length}</small></label>)}</div><QuickNotesPanel notes={data.quickNotes||[]} onChange={notes=>update({...dataRef.current,quickNotes:notes})}/><div className="sidebar-bottom"><div className="sidebar-utilities"><div className="sidebar-progress">{data.tasks.filter(t=>t.status==='Done').length} completed · {data.tasks.length} planned</div><div className={'sidebar-local-save'+(message.startsWith('NOT SAVED')?' sidebar-save-error':'')}>{message.startsWith('NOT SAVED')?message:dirty?'Saving…':message}</div><button className="sidebar-save" onClick={saveNow}>Save now · GitHub</button><button className="sidebar-snapshot" onClick={()=>save('Manual snapshot · '+new Date().toLocaleString())}><Archive size={15}/> Snapshot</button></div><div className="quiet-card"><button onClick={()=>setHelp(true)}>A quick guide <ArrowUpRight size={14}/></button></div><button className="nav" onClick={()=>download('vubio-planner-backup.json',JSON.stringify({version:1,data,archives},null,2))}><Download size={16}/> Export backup</button><label className="nav import">↑ Import backup<input type="file" accept="application/json" onChange={async e=>{try{const f=e.target.files?.[0];if(!f)return;const b=JSON.parse(await f.text());if(b.version!==1||!validData(b.data)||b.archives?.some((a:any)=>!validData(a.data)||typeof a.html!=='string'||typeof a.week!=='string'))throw Error();if(confirm('Replace your planner with this backup? Your current work will be snapshotted first.')){if(await save('Before import')){update(b.data);if(Array.isArray(b.archives)){const store=readStore();store.archives=[...store.archives,...b.archives.filter((a:any)=>!store.archives.some((c:any)=>c.id===a.id))];localStorage.setItem('vubio-planner-v1',JSON.stringify(store));setArchives(store.archives)}}}}catch{alert('This file is not a valid planner backup.')}}}/></label></div></aside>
 <main>{message.startsWith("NOT SAVED")&&<div className="save-error-banner"><strong>{message}</strong><button onClick={()=>{try{download("planner-stored-record.json",localStorage.getItem("vubio-planner-v1")||"null")}catch{download("planner-current-view.json",JSON.stringify({version:1,data:dataRef.current,archives},null,2))}}}>Export stored copy</button>{storageBlocked.current&&<button onClick={resetTestDatabase}>Reset test data</button>}</div>}{focusMode&&<div className="focus-floating"><button onClick={()=>setFocusControls(v=>!v)} title={focusControls?"Hide canvas controls":"Show canvas controls"}>{focusControls?<PanelTopClose size={17}/>:<PanelTopOpen size={17}/>} {focusControls?"Hide tools":"Show tools"}</button><button onClick={()=>{setFocusMode(false);setFocusControls(true)}} title="Exit full canvas"><Minimize2 size={17}/> Exit full canvas</button></div>}<div className="toolbar"><div className="date-nav"><button aria-label="Previous week" onClick={()=>shiftRange(-1)}><ChevronLeft size={17}/></button><strong>{fmt(shownFrom)} – {fmt(shownTo)}, {shownTo.getFullYear()}</strong><button aria-label="Next week" onClick={()=>shiftRange(1)}><ChevronRight size={17}/></button><button className="today" onClick={centerToday}>Today</button></div><div className="week-shortcuts" role="group" aria-label="Quick week views"><button title="Jump to the previous calendar week" className={view==='week'&&week.getTime()===addDays(monday(now),-7).getTime()?'active':''} onClick={()=>quickWeek(-1)}>Last week</button><button title="Jump to the upcoming calendar week" className={view==='week'&&week.getTime()===addDays(monday(now),7).getTime()?'active':''} onClick={()=>quickWeek(1)}>Next week</button></div><div className="view-toggle"><button className={view==='week'?'chosen':''} onClick={()=>changeView('week')}>Week</button><button className={view==='three'?'chosen':''} onClick={()=>changeView('three')}>3 days</button><button className={view==='day'?'chosen':''} onClick={()=>changeView('day')}>Day</button></div><button onClick={()=>setZoom(Math.max(.15,zoom-.2))}>−</button><span className="zoom" title="Horizontal zoom / vertical zoom">X {Math.round(zoom*100)}% · Y {Math.round(verticalZoom*100)}%</span><button onClick={()=>setZoom(Math.min(4,zoom+.2))}>+</button><button className="reset-view" onClick={resetView} title="Fit the current Monday–Friday workweek at 100% zoom"><RotateCcw size={14}/> Reset view</button><label className="night"><input type="checkbox" checked={night} onChange={e=>setNight(e.target.checked)}/> Overnight</label><div className="planner-actions"><button className="focus-entry" onClick={()=>{setFocusMode(v=>!v);setFocusControls(true)}} title="Expand the planning canvas"><Maximize2 size={16}/> Full canvas</button><button className="primary planner-new-task" onClick={()=>create()}><Plus size={17}/> New task</button></div></div>
 <div className="canvas-tools"><span><i className="live-dot"/> {data.tasks.filter(t=>t.status==='Done').length} completed <em> / </em>{data.tasks.length} planned</span><label className={'canvas-pending-switch'+(unfinishedOnly?' active':'')} title="Hide finished tasks and handled canvas notes without changing their status"><input type="checkbox" checked={unfinishedOnly} onChange={e=>{setUnfinishedOnly(e.target.checked);clearSelection();setChecklistOpen(null);setExpandedNote(null)}}/> Unfinished only</label><div className="palette" aria-label={selectedIds.length?"Color for selected tasks":"Color for next task"}><span>{selectedIds.length?`Selected color (${selectedIds.length})`:"Next color"}</span>{colors.map((c,i)=><button key={c} title={selectedIds.length?`Apply ${c} to selection`:`Use ${c} for next task`} aria-label={selectedIds.length?`Change selected tasks to color ${i+1}`:`Choose color ${i+1}`} aria-pressed={selectedIds.length?selectedIds.every(id=>data.tasks.find(t=>t.id===id)?.color===c):selectedColor===i} className={(selectedIds.length?selectedIds.every(id=>data.tasks.find(t=>t.id===id)?.color===c):selectedColor===i)?'active':''} onClick={()=>recolorSelection(c,i)} style={{background:c}}/>)}</div><div className="search"><Search size={15}/><input placeholder="Search all weeks…" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<div className="search-results">{data.tasks.filter(t=>(t.title+' '+t.notes+' '+t.project).toLowerCase().includes(search.toLowerCase())).map(t=><button key={t.id} onClick={()=>jump(t)}>{t.title}<small>{fmt(new Date(t.start))} · {t.project}</small></button>)}{!data.tasks.some(t=>(t.title+' '+t.notes+' '+t.project).toLowerCase().includes(search.toLowerCase()))&&<p>No matching tasks</p>}</div>}</div><button className={noteMode?"note-tool active":"note-tool"} onClick={()=>{setNoteMode(v=>!v);setTagMode(false)}} title="Click anywhere on the canvas to pin a small Ask & discuss note"><MessageCircle size={15}/>{noteMode?"Click canvas to pin…":"Pin note"}</button><button className={tagMode?"tag-tool active":"tag-tool"} title="Attach a labeled tag to a task" onClick={()=>{setTagMode(v=>!v);setNoteMode(false)}}><TagIcon size={15}/>{tagMode?"Click a task to tag…":"Add tag"}</button><button className="undo-tool" title={`Undo last planner change (Ctrl+Z) · ${undoCount} of 5 available`} aria-label={`Undo last change, ${undoCount} steps available`} disabled={undoCount===0} onClick={performUndo}><Undo2 size={15}/> Undo{undoCount>0?` ${undoCount}`:""}</button><button className={linkFrom?'link-active':''} onClick={()=>{if(selected)setLinkFrom(selected);else alert('Click a task first, then Connect, then the next task.')}}><Link2 size={15}/>{linkFrom?'Click next task…':'Connect'}</button><label><input type="checkbox" checked={dashed} onChange={e=>setDashed(e.target.checked)}/> Potential</label><button className="canvas-snapshot" onClick={()=>save('Manual snapshot · '+new Date().toLocaleString())}><Archive size={15}/> Snapshot</button><div role="status" className={"save-indicator "+(message.startsWith("NOT SAVED")?"save-error":"")}>{message.startsWith("NOT SAVED")?message:dirty?"Saving…":message}</div><button className="save-now" onClick={saveNow} title="Save the browser database, then upload to GitHub (or open GitHub setup)">Save now · GitHub</button>{storageBlocked.current&&<button className="reset-save" onClick={resetTestDatabase}>Reset test data</button>}<button className="focus-entry" onClick={()=>{setFocusMode(v=>!v);setFocusControls(true)}} title="Expand the planning canvas"><Maximize2 size={16}/> Full canvas</button></div>
 <div className="timeline" ref={scroll} onPointerDownCapture={marqueePointerDown} onContextMenu={showContextMenu}><div className={"canvas"+(tagMode?" placing-tag":"")+(noteMode?" placing-note":"")} ref={canvas} style={{width,height}} onPointerDown={drawOnCanvas} onDoubleClick={e=>{if(e.target!==canvas.current)return;const r=e.currentTarget.getBoundingClientRect();create(fromX(e.clientX-r.left),logicalY(e.clientY-r.top))}}><div className="ruler" onPointerDown={drawOnRuler} title="Drag horizontally along the ruler to reserve time across the entire canvas">{Array.from({length:totalDays},(_,i)=>{const d=addDays(origin,i);return <div className={'day '+(isWeekend(d)?'weekend ':'')+(day(now).getTime()===d.getTime()?'current':'')} key={i} style={{left:i*dayW,width:dayW}}><button onClick={()=>{setFocusDate(day(d));setWeek(monday(d));setView('day')}}>{d.toLocaleDateString('en-US',{weekday:'short'})} <b>{d.getDate()}</b>{d.getDay()===1&&<small>{d.toLocaleDateString('en-US',{month:'short'})}</small>}</button>{coreHoursWidth>0&&<div className="core-hours-ruler-shade" aria-hidden="true" style={{left:coreHoursLeft,width:coreHoursWidth}}/>}<div className="halfday-labels" aria-hidden="true">{periods.map(period=><span key={period.label} className="halfday-label" style={{left:period.offset*px,width:period.duration*px}}>{period.label}</span>)}</div><div className="ticks">{Array.from({length:hours},(_,j)=><span key={j} style={{left:j*px,fontSize:Math.max(8,Math.min(11,px*.65))}}>{hourLabel12(startHour+j)}</span>)}</div></div>})}{(data.timeBlocks||[]).map(block=>{const start=x(new Date(block.start)),end=x(new Date(block.end));return <button key={block.id} type="button" className="time-block-chip" style={{left:start,backgroundColor:block.color,color:'#fff'}} title={block.title+' · '+taskTimeLabel(block.start,(new Date(block.end).getTime()-new Date(block.start).getTime())/60000)+' · Click to edit'} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setTimeBlockEdit({...block})}}><CalendarDays size={12}/><span>{block.title}</span></button>})}{timeBlockPreview&&<div className="time-block-preview-chip" style={{left:timeBlockPreview.x,width:Math.max(12,timeBlockPreview.w)}}>Reserve time</div>}</div>{Array.from({length:totalDays},(_,i)=><div className={'day-grid'+(isWeekend(addDays(origin,i))?' weekend':'')} key={i} style={{left:i*dayW,width:dayW,height:height-80,pointerEvents:'none'}}>{coreHoursWidth>0&&<span className="core-hours-canvas-shade" key="core-hours" aria-hidden="true" style={{left:coreHoursLeft,width:coreHoursWidth}}/>}{Array.from({length:hours-1},(_,j)=><span className={'time-grid-line'+(startHour+j+1===12?' noon-grid-line':'')} key={j} style={{left:(j+1)*px}}/>)}</div>)}
 {(data.timeBlocks||[]).map(block=><div key={block.id} className="time-block-band" aria-hidden="true" style={{left:x(new Date(block.start)),width:Math.max(1,x(new Date(block.end))-x(new Date(block.start))),top:80,height:height-80,backgroundColor:block.color+'44',borderColor:block.color+'83'}}/>)}
 {timeBlockPreview&&<div className="time-block-band time-block-band-preview" aria-hidden="true" style={{left:timeBlockPreview.x,width:Math.max(1,timeBlockPreview.w),top:80,height:height-80}}/>}
 <svg className="connections" width={width} height={height}>{data.edges.map(e=>{const a=visible.find(t=>t.id===e.from),b=visible.find(t=>t.id===e.to);if(!a||!b)return null;const ax=x(new Date(new Date(a.start).getTime()+a.duration*60000)),bx=x(new Date(b.start)),by=screenY(b.y)+screenHeight(b.height)/2,ay=sourceConnectionY(screenY(a.y),screenHeight(a.height),by);return <g key={e.id} data-edge-id={e.id} className={connectionVisuallyDone(a,b)?'edge-done':undefined}><defs><linearGradient id={'edge-'+e.id} gradientUnits="userSpaceOnUse" x1={ax} y1={ay} x2={bx===ax?bx+1:bx} y2={by}><stop offset="0%" stopColor={a.color}/><stop offset="100%" stopColor={b.color}/></linearGradient><marker id={'head-'+e.id} markerWidth="5" markerHeight="5" refX="4.5" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5" fill={b.color}/></marker></defs><path d={connectionBezierPath(ax,ay,bx,by)} stroke={`url(#edge-${e.id})`} opacity={blocked.has(b.id)?.28:.93} strokeWidth={selectedEdge===e.id?3:1.5} strokeDasharray={e.dashed?'7 5':undefined} fill="none" markerEnd={`url(#head-${e.id})`} className={selectedEdge===e.id?"edge-selected":""} style={{pointerEvents:'stroke',cursor:'pointer'}} onClick={ev=>{ev.stopPropagation();setSelectedEdge(e.id);setSelected(null);setSelectedIds([])}} onDoubleClick={()=>{if(confirm('Remove this connection?'))update({...data,edges:data.edges.filter(a=>a.id!==e.id)})}}/><path d={connectionBezierPath(ax,ay,bx,by)} stroke="transparent" strokeWidth="16" fill="none" style={{pointerEvents:'stroke',cursor:'pointer'}} onClick={ev=>{ev.stopPropagation();setSelectedEdge(e.id);setSelected(null);setSelectedIds([])}} onDoubleClick={()=>{if(confirm('Remove this connection?'))update({...data,edges:data.edges.filter(a=>a.id!==e.id)})}}/></g>})}{linkPreview&&(()=>{const t=visible.find(a=>a.id===linkPreview.from);if(!t)return null;const ax=x(new Date(new Date(t.start).getTime()+t.duration*60000)),ay=sourceConnectionY(screenY(t.y),screenHeight(t.height),linkPreview.toY);return <path d={connectionBezierPath(ax,ay,linkPreview.toX,linkPreview.toY)} stroke={t.color} strokeWidth="1.5" strokeDasharray="8 5" opacity=".9" fill="none"/>})()}</svg>
 {drawing&&<div className="draw-preview" style={{left:drawing.x,top:drawing.y,width:Math.max(8,drawing.w),height:Math.max(44,drawing.h),borderColor:colors[selectedColor],background:colors[selectedColor]+'66'}}><span>New task · {durationLabel(Math.max(15,Math.round((fromX(drawing.x+drawing.w).getTime()-fromX(drawing.x).getTime())/60000/15)*15))}</span></div>}
 {marquee&&<div className="marquee-selection" style={{left:marquee.left,top:marquee.top,width:marquee.width,height:marquee.height}}><span>{marquee.count} selected</span></div>}
 {visible.map(t=>{const left=x(new Date(t.start)),end=x(new Date(new Date(t.start).getTime()+t.duration*60000)),prep=x(new Date(new Date(t.start).getTime()-t.prep*60000)),layout=titleModeFor(t,Math.max(8,end-left));return <div key={t.id}>{t.prep>0&&<div className={'prep'+(t.status==='Done'?' prep-done':'')} style={{left:prep,top:screenY(t.y),width:Math.max(6,left-prep),height:screenHeight(t.height),borderColor:t.color,color:t.color,background:t.color+'0c'}} onPointerDown={e=>gesture(e,t,'prep')} title="Drag to adjust preparation time"><span>PREPARATION</span><small>{durationLabel(t.prep)}</small></div>}<div data-task-id={t.id} className={'task '+(projectName(t.project)?'has-project ':'')+(layout==='compact'?'compact ':layout==='vertical'?'vertical ':'')+(selectedIds.includes(t.id)?'selected ':'')+(t.groupId?'grouped ':'')+(t.status==='Done'?'done ':t.status==='Failed'?'failed ':'')+(blocked.has(t.id)?'blocked ':'')} style={{left,top:screenY(t.y),width:Math.max(8,end-left),height:screenHeight(t.height),background:t.color+'55',borderColor:t.color,color:`color-mix(in srgb, ${t.color} 60%, black)`}} onPointerDown={e=>gesture(e,t,e.altKey?'move':e.shiftKey?'prep':'move')} onDoubleClick={e=>{e.stopPropagation();setEdit({...t})}} title={`${t.title} · ${taskTimeLabel(t.start,t.duration)}${blocked.has(t.id)?' · Downstream of a stopped/failed task':''}`}>{(data.tags||[]).some(tag=>tag.taskId===t.id)&&<div className="task-tags">{(data.tags||[]).filter(tag=>tag.taskId===t.id).map(tag=><button type="button" key={tag.id} className={"attached-tag tag-"+tag.shape} style={{background:tag.color}} title="Double-click to edit task tag" onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>{e.stopPropagation();setTagEdit({...tag})}}>{tag.text}</button>)}</div>}<div className="task-content" style={layout==='compact'&&compactPositions.get(t.id)?{left:compactPositions.get(t.id)!.left,top:compactPositions.get(t.id)!.top}:undefined}>{projectName(t.project)&&<div className="task-meta"><span className="project-chip" style={{backgroundColor:projectBadgeColor(projectName(t.project))}} title={`Project: ${projectName(t.project)}`}>{projectName(t.project)}</span></div>}<div className="task-title-row">{inlineTitle?.id===t.id?<input className="task-inline-title-input" aria-label="Edit task title" autoFocus value={inlineTitle.value} onFocus={e=>e.currentTarget.select()} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()} onChange={e=>setInlineTitle({id:t.id,value:e.target.value})} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();finishInlineTitle(t.id,e.currentTarget.value)}else if(e.key==='Escape'){e.preventDefault();e.currentTarget.dataset.cancel='true';setInlineTitle(null)}}} onBlur={e=>{if(e.currentTarget.dataset.cancel!=='true')finishInlineTitle(t.id,e.currentTarget.value)}}/>:<strong><span className="task-title-click" title="Click to rename this task" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();selectTask(t.id);setInlineTitle({id:t.id,value:t.title})}} onDoubleClick={e=>e.stopPropagation()}>{t.status==='Done'?'✓ ':t.status==='Failed'?'✕ ':''}{t.title}</span></strong>}</div><div className="task-time-row"><small className="task-time-text">{taskTimeLabel(t.start,t.duration)}</small>{t.checklist.length>0&&<button type="button" className={"task-checklist-trigger"+(t.checklist.every(c=>c.done)?" checklist-complete":"")} title="Click to open and work on subtasks" aria-label={`Open checklist: ${t.checklist.filter(c=>c.done).length} of ${t.checklist.length} done`} aria-haspopup="dialog" onPointerDown={e=>e.stopPropagation()} onClick={e=>openTaskChecklist(e,t.id)} onDoubleClick={e=>e.stopPropagation()}><ListChecks size={15}/><span>{t.checklist.filter(c=>c.done).length}/{t.checklist.length}</span></button>}</div>{t.notes.trim()&&<p className="task-notes">{t.notes}</p>}{t.checklist.length>0&&<ul className="task-checklist">{t.checklist.map((c,i)=><li key={i}>{c.done?"☑":"☐"} {c.text}</li>)}</ul>}</div>{t.notes.trim()&&<button type="button" className="task-notes-trigger" title="Open notes & protocol details" aria-label="Open notes & protocol details" aria-haspopup="dialog" onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();focusTaskNotes.current=true;setEdit({...t})}}><FileText size={12}/></button>}{layout==='vertical'&&<small className="task-time-outside">{taskTimeLabel(t.start,t.duration)}</small>}<button type="button" className={"priority-mark "+(t.badgeTag?'custom-badge':'priority-'+priorityNumber(t.priority))} style={t.badgeTag?{background:t.badgeTag.color,color:badgeTextColor(t.badgeTag.color)}:undefined} title={t.badgeTag?`${t.badgeTag.text} · Click to edit · Right-click for options`:`Click to change priority · P${priorityNumber(t.priority)} · ${priorityNames[priorityNumber(t.priority)]} · Right-click for custom tag`} aria-label={t.badgeTag?`Edit custom tag ${t.badgeTag.text}`:`Change priority, currently P${priorityNumber(t.priority)}`} onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();if(t.badgeTag)openBadgeEditor(t);else patch(t.id,{priority:String(priorityNumber(t.priority)===1?5:priorityNumber(t.priority)-1)})}}><span>{t.badgeTag?t.badgeTag.text:`P${priorityNumber(t.priority)}${priorityNumber(t.priority)<=2?"!".repeat(3-priorityNumber(t.priority)):""}`}</span></button><button className="task-check" aria-label={t.status==='Done'?'Mark as failed':t.status==='Failed'?'Reset to planned':'Mark as done'} title={t.status==='Done'?'Done → Failed':t.status==='Failed'?'Failed → Planned':'Planned → Done'} onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();patch(t.id,{status:nextTaskStatus(t.status)})}}>{t.status==='Failed'?<X size={13}/>:<Check size={13}/>}</button><div className="resize-x" onPointerDown={e=>gesture(e,t,'duration')}/><div className="resize-y" onPointerDown={e=>gesture(e,t,'height')}/><div className="resize-corner corner-nw" title="Drag top-left corner to resize" onPointerDown={e=>gesture(e,t,'corner-nw')}/><div className="resize-corner corner-ne" title="Drag top-right corner to resize" onPointerDown={e=>gesture(e,t,'corner-ne')}/><div className="resize-corner corner-sw" title="Drag bottom-left corner to resize" onPointerDown={e=>gesture(e,t,'corner-sw')}/><div className="resize-corner corner-se" title="Drag bottom-right corner to resize" onPointerDown={e=>gesture(e,t,'diagonal')}/>{['Done','Failed','Stopped'].includes(t.status)&&<span className={'endmark '+t.status}>{t.status==='Done'?'✓':'×'} {t.status}</span>}</div></div>})}
 {data.questions.filter(q=>noteVisibleOnCanvas(q,unfinishedOnly)).map(q=><div key={q.id} data-note-id={q.id} className={'floating-note'+(q.done?' note-done':'')+(expandedNote===q.id||hoveredNote===q.id?' expanded':'')} style={{left:x(new Date(q.at!)),top:screenY(q.y||0),background:q.color||noteColors[0]}} onPointerEnter={e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')startNoteHover(q.id)}} onPointerLeave={clearNoteHover} onPointerDown={e=>moveNote(e,q)} onClick={e=>{e.stopPropagation();if(noteDragged.current===q.id){noteDragged.current=null;return}setExpandedNote(v=>v===q.id?null:q.id)}} onDoubleClick={e=>{e.stopPropagation();setNoteEdit({...q})}} title="Drag to move · Hover for 5 seconds to preview · Click to expand · Double-click to edit"><div className="floating-note-head"><MessageCircle size={13}/><b>ASK / DISCUSS</b><button type="button" title={q.done?'Mark as pending':'Mark discussed'} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();update({...dataRef.current,questions:dataRef.current.questions.map(a=>a.id===q.id?{...a,done:!a.done}:a)})}}>{q.done?'✓':'○'}</button></div><p>{q.text}</p><small>{q.done?'Discussed · ':''}Flexible reminder · Double-click to edit</small></div>)}
 {snapPreview&&<div className="snap-line" style={{left:x(snapPreview),height:height-80}}><span>SNAP · {snapPreview.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</span></div>}<div className="now-line" style={{left:x(now),height:height-80}}><span>NOW {now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span></div>{!data.tasks.length&&!data.questions.some(q=>q.pinned!==false)&&<div className="empty" style={{left:bufferDays*dayW+60,top:screenY(90)}}><FlaskConical size={32}/><h2>A clear canvas for your next discovery.</h2><p>Drag on empty canvas to draw a task, or double-click to add one.</p><button className="primary" onClick={()=>create()}>Create a task</button><button onClick={()=>{update({...sample(),quickNotes:dataRef.current.quickNotes||[]});if(scroll.current)scroll.current.scrollTop=0}}>Explore an example week</button></div>}</div></div>
  <section ref={bottomPanelRef} className="bottom-panel" style={bottomPanelHeight===null?undefined:{height:bottomPanelHeight}}>
 <div className="bottom-resize-handle" role="separator" aria-orientation="horizontal" aria-label="Resize Ask & discuss panel" tabIndex={0} title="Drag upward to expand notes · Double-click to reset" onPointerDown={startBottomResize} onKeyDown={keyboardBottomResize} onDoubleClick={()=>setBottomPanelHeight(null)}><span/></div>
 <div className="panel-tabs"><button className={panel==='discuss'?'chosen':''} onClick={()=>setPanel('discuss')}><MessageCircle size={16}/> Ask & discuss <span>{data.questions.filter(q=>!q.done).length}</span></button><button className={panel==='notes'?'chosen':''} onClick={()=>setPanel('notes')}><StickyNote size={16}/> Scratchpad</button>
 {panel==='discuss'&&<div className="note-toolbar-actions">
 <form onSubmit={e=>{e.preventDefault();if(question.trim()){saveNote(makeNote(question.trim()));setQuestion('')}}}><Plus size={15}/><input placeholder="Ask someone, pick up supplies, follow up…" value={question} onChange={e=>setQuestion(e.target.value)}/><button className="note-create-button" type="button" disabled={!question.trim()} onClick={()=>{if(question.trim()){saveNote(makeUnpinnedNote(question.trim()));setQuestion('')}}}>Create</button><button className="primary" type="submit">Pin on canvas</button></form>
 <div className="note-inbox-controls"><label className="note-pending-switch"><input type="checkbox" checked={notePendingOnly} onChange={e=>setNotePendingOnly(e.target.checked)}/> Unfinished only <span>{data.questions.filter(q=>!q.done).length}</span></label><label className="note-inbox-sort">Sort by <select value={noteSort} onChange={e=>setNoteSort(e.target.value as NoteOrder)} aria-label="Sort notes"><option value="original">Original order</option><option value="time">Timeline date / time</option><option value="color">Note color</option></select></label><label className="note-inbox-search"><Search size={13}/><input type="search" aria-label="Search Ask and discuss notes" placeholder="Search notes…" value={noteSearch} onChange={e=>setNoteSearch(e.target.value)}/></label><span className="note-inbox-count">Showing {visibleNotes.length} of {data.questions.length}</span></div>
 </div>}
 </div>
 {panel==='discuss'?<div className="questions note-inbox">
  {visibleNotes.length>0?<div className="note-inbox-list">{visibleNotes.map(q=><div className="note-inbox-item" key={q.id} style={{background:q.color||noteColors[0],borderLeftColor:q.color||noteColors[0]}}>
   <button className={q.done?'note-inbox-title checked':'note-inbox-title'} onClick={()=>showNote(q)} title={q.pinned===false?'Edit unpinned note':'Jump to this note on the canvas'}><MessageCircle size={14} color="#8f7854"/><span>{q.text}</span></button>
   {q.pinned===false?<small className="note-unpinned">unpinned</small>:noteSort==='time'&&q.at&&<small className="note-inbox-time" title="Pinned position on timeline">{new Date(q.at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small>}
   <button onClick={()=>setNoteEdit({...q})} title="Edit note"><StickyNote size={14}/></button>
   <button onClick={()=>update({...dataRef.current,questions:dataRef.current.questions.map(a=>a.id===q.id?{...a,done:!a.done}:a)})} title={q.done?'Mark pending':'Mark discussed'}>{q.done?'↺':'✓'}</button>
  </div>)}</div>:data.questions.length>0&&<p className="note-inbox-empty">{noteSearch?'No notes match your search.':'All matching notes are handled. Turn off “Unfinished only” to see them.'}</p>}
 </div>:<textarea className="scratchpad" placeholder="Ideas, observations, quick calculations…" value={data.notes} onChange={e=>changeScratchpad(e.target.value)} onBlur={()=>{scratchpadEditing.current=false}}/>}
 </section>
 </main>
 {dailyOpen&&<DailySchedule
  initialDate={day(now)} now={now} tasks={data.tasks} timeBlocks={data.timeBlocks||[]}
  onClose={()=>setDailyOpen(false)}
  onEditTask={id=>{const task=dataRef.current.tasks.find(t=>t.id===id);if(task){setDailyOpen(false);setEdit({...task})}}}
  onEditBlock={id=>{const block=(dataRef.current.timeBlocks||[]).find(b=>b.id===id);if(block){setDailyOpen(false);setTimeBlockEdit({...block})}}}
  onChangeTask={(id,start,duration)=>patch(id,{start:local(start),duration})}
  onChangeBlock={(id,start,end)=>update({...dataRef.current,timeBlocks:(dataRef.current.timeBlocks||[]).map(block=>block.id===id?{...block,start:local(start),end:local(end)}:block)})}
 />}
 {contextMenu&&<div className="canvas-context-menu" role="menu" aria-label={contextEdge?'Connection actions':contextTask?'Task actions':'Canvas actions'} style={{left:contextMenu.x,top:contextMenu.y}} onContextMenu={e=>e.preventDefault()}>
  <div className="context-menu-caption">{contextEdge&&contextSource&&contextTarget?`${contextSource.title} → ${contextTarget.title}`:contextTask?(contextSelection.length>1?`${contextSelection.length} tasks selected`:contextTask.title):'Canvas actions'}<small>{contextEdge?'Insert a step or remove this arrow':contextTask?'Right-click actions · Right-drag to select multiple':'Add an item at this position'}</small></div>
  {contextMenu.badge&&contextTask?<>
   <button role="menuitem" onClick={()=>openBadgeEditor(contextTask)}><TagIcon size={15}/> {contextTask.badgeTag?'Edit custom tag':'Convert to custom tag'}</button>
   {contextSelection.some(id=>data.tasks.find(t=>t.id===id)?.badgeTag)&&<button role="menuitem" onClick={()=>applyBadge(contextSelection,null)}><RotateCcw size={15}/> Restore original priority</button>}
   <div className="context-menu-separator"/>
   {[1,2,3,4,5].map(n=><button role="menuitem" key={n} onClick={()=>applyBadge(contextSelection,null,String(n))}>P{n} · {priorityNames[n]}</button>)}
  </>:contextEdge&&contextSource&&contextTarget?<>
   <button role="menuitem" onClick={()=>insertTaskOnEdge(contextEdge.id,contextMenu.at,contextMenu.canvasY)}><Plus size={16}/> Insert task on connection</button>
   <button role="menuitem" className="context-danger" onClick={()=>{update({...dataRef.current,edges:dataRef.current.edges.filter(e=>e.id!==contextEdge.id)});setSelectedEdge(null);setContextMenu(null)}}><X size={15}/> Remove connection</button>
  </>:contextTask?<>
   <button role="menuitem" disabled={contextSelection.length<2} onClick={()=>{groupSelected(contextSelection);setContextMenu(null)}}><span className="menu-symbol">▦</span> Group selected tasks <kbd>{contextSelection.length}</kbd></button>
   <button role="menuitem" disabled={!canUngroup} onClick={()=>{ungroupSelected(contextSelection);setContextMenu(null)}}><span className="menu-symbol">▤</span> Ungroup tasks</button>
   <div className="context-menu-separator"/>
   <button role="menuitem" onClick={()=>{setEdit({...contextTask});setContextMenu(null)}}><StickyNote size={15}/> Edit task details</button>
   <button role="menuitem" onClick={()=>openBadgeEditor(contextTask)}><TagIcon size={15}/> {contextTask.badgeTag?'Edit custom badge':'Convert priority to custom tag'}</button>
   <button role="menuitem" onClick={()=>openTaskTag(contextTask)}><TagIcon size={15}/> Add tag</button>
   <button role="menuitem" onClick={()=>{setNoteEdit(makeNote('',new Date(contextTask.start),contextTask.y+contextTask.height+30));setContextMenu(null)}}><MessageCircle size={15}/> Pin Ask / discuss note</button>
   <button role="menuitem" onClick={()=>{setLinkFrom(contextTask.id);setContextMenu(null)}}><Link2 size={15}/> Connect from this task</button>
   <button role="menuitem" onClick={()=>{patch(contextTask.id,{status:nextTaskStatus(contextTask.status)});setContextMenu(null)}}><Check size={15}/> {contextTask.status==='Done'?'Mark as failed':contextTask.status==='Failed'?'Reset to planned':'Mark as done'}</button>
   <button role="menuitem" onClick={()=>duplicateSelectedTasks(contextSelection)}><Plus size={15}/> Duplicate {contextSelection.length>1?`selected tasks (${contextSelection.length})`:'task'}</button>
   <button role="menuitem" onClick={()=>makeDiagram(contextSelection)}><Download size={15}/> Make a diagram {contextSelection.length>1?`(${contextSelection.length})`:''}</button>
   <div className="context-menu-separator"/>
   <button className="context-danger" role="menuitem" onClick={()=>{if(confirm(`Delete ${contextSelection.length} selected task${contextSelection.length===1?'':'s'} and their connections?`))removeSelected(contextSelection);setContextMenu(null)}}><X size={15}/> Delete selected {contextSelection.length>1?`(${contextSelection.length})`:''}</button>
  </>:<>
   {selectedIds.length>0&&<button role="menuitem" onClick={()=>makeDiagram(selectedIds)}><Download size={15}/> Make a diagram ({selectedIds.length})</button>}
   <button role="menuitem" onClick={()=>{create(contextMenu.at,Math.max(12-verticalPad,contextMenu.canvasY));setContextMenu(null)}}><Plus size={15}/> New task here</button>
   <button role="menuitem" onClick={()=>{setNoteEdit(makeNote('',contextMenu.at,contextMenu.canvasY));setContextMenu(null)}}><MessageCircle size={15}/> Pin Ask / discuss note</button>
   <button role="menuitem" onClick={()=>{clearSelection();setContextMenu(null)}}><X size={15}/> Clear selection</button>
  </>}
 </div>}
 <GithubSyncPanel loaded={loaded} revision={revision} dirty={dirty} localSaveError={message.startsWith('NOT SAVED')} manualSaveRequest={githubSaveRequest}/>
 {checklistOpen&&checklistTask&&!edit&&<section className="task-checklist-popover" role="dialog" aria-label={`Subtasks for ${checklistTask.title}`} style={{left:checklistOpen.x,top:checklistOpen.y}} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
  <div className="quick-checklist-heading"><div><span>SUBTASKS</span><strong>{checklistTask.title}</strong></div><button type="button" onClick={()=>setChecklistOpen(null)} aria-label="Close checklist"><X size={17}/></button></div>
  <div className="quick-checklist-progress"><ListChecks size={16}/><b>{checklistTask.checklist.filter(step=>step.done).length}/{checklistTask.checklist.length}</b> completed</div>
  <div className="quick-checklist-list">{checklistTask.checklist.length===0&&<p className="quick-checklist-empty">No steps yet. Add your first one below.</p>}{checklistTask.checklist.map((step,i)=><div className={'quick-checklist-item'+(step.done?' completed':'')} key={i}><input type="checkbox" aria-label={`Complete ${step.text||'subtask '+(i+1)}`} checked={step.done} onChange={e=>changeChecklistStep(checklistTask.id,i,{done:e.target.checked})}/><input aria-label={`Subtask ${i+1}`} value={step.text} placeholder={`Step ${i+1}`} onChange={e=>changeChecklistStep(checklistTask.id,i,{text:e.target.value})}/><button type="button" aria-label={`Remove step ${i+1}`} title="Remove step" onClick={()=>changeChecklistStep(checklistTask.id,i,null)}><X size={14}/></button></div>)}</div>
  <form className="quick-checklist-add" onSubmit={e=>{e.preventDefault();addChecklistStep(checklistTask.id,checklistDraft)}}><input aria-label="New subtask" value={checklistDraft} placeholder="Add another step…" onChange={e=>setChecklistDraft(e.target.value)}/><button type="submit" disabled={!checklistDraft.trim()}><Plus size={15}/> Add</button></form>
  <div className="quick-checklist-hint">Changes save automatically · Double-click the task for full details</div>
 </section>}
 <table id="exportTable" style={{display:'none'}}><thead><tr><th>Task</th><th>Project</th><th>Start</th><th>Minutes</th><th>Preparation</th><th>Status</th><th>Details & checklist</th><th>Next steps</th></tr></thead><tbody>{data.tasks.map(t=><tr key={t.id}><td>{t.title}</td><td>{t.project}</td><td>{t.start}</td><td>{t.duration}</td><td>{t.prep}</td><td>{t.status}</td><td>{t.notes}{t.checklist.map(c=><p key={c.text}>{c.done?'☑':'☐'} {c.text}</p>)}</td><td>{data.edges.filter(e=>e.from===t.id).map(e=>(e.dashed?'Potential: ':'')+data.tasks.find(a=>a.id===e.to)?.title).join('; ')}</td></tr>)}</tbody></table>
 {edit&&<div className="overlay" onClick={closeTaskEditor}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();if(edit.duration<15||!Number.isFinite(edit.duration)||!taskEnd(edit.start,edit.duration))return;saveTaskDetails(edit)}}><div className="modal-heading"><span>TASK DETAILS</span><button type="button" aria-label="Close" onClick={closeTaskEditor}><X size={20}/></button></div><input ref={titleInput} autoFocus className="title-input" required aria-label="Task title" value={edit.title} onChange={e=>setEdit({...edit,title:e.target.value})}/><div className="fields"><label>Project (optional)<input value={projectName(edit.project)} placeholder="e.g. Ferroptosis imaging" onChange={e=>setEdit({...edit,project:e.target.value})}/></label><label>Priority / badge<select value={edit.badgeTag?'custom':String(priorityNumber(edit.priority))} onChange={e=>setEdit({...edit,priority:e.target.value,badgeTag:undefined})}>{edit.badgeTag&&<option value="custom">Custom: {edit.badgeTag.text}</option>}<option value="1">P1 · Critical !!!</option><option value="2">P2 · High !!</option><option value="3">P3 · Normal</option><option value="4">P4 · Low</option><option value="5">P5 · Someday</option></select></label><label>Start<input type="datetime-local" required value={edit.start} onChange={e=>setEdit({...edit,start:e.target.value})}/></label><div className="duration-field"><div className="duration-head"><span>Duration</span><div className="duration-anchor-toggle" role="group" aria-label="Choose fixed time when changing duration"><button type="button" className={durationAnchor==='start'?'active':''} aria-pressed={durationAnchor==='start'} onClick={()=>setDurationAnchor('start')}>Keep start</button><button type="button" className={durationAnchor==='end'?'active':''} aria-pressed={durationAnchor==='end'} onClick={()=>setDurationAnchor('end')}>Keep end</button></div></div><div className="duration-inputs"><label><input type="number" min="0" step="1" inputMode="numeric" aria-label="Duration hours" value={durationParts(edit.duration).hours} onChange={e=>setEdit(withDuration(edit,Math.max(0,Math.floor(Number(e.target.value)||0))*60+durationParts(edit.duration).minutes,durationAnchor,local))}/><span>h</span></label><label><input type="number" min="0" max="59" step="1" inputMode="numeric" aria-label="Duration minutes" value={durationParts(edit.duration).minutes} onChange={e=>setEdit(withDuration(edit,durationParts(edit.duration).hours*60+Math.min(59,Math.max(0,Math.floor(Number(e.target.value)||0))),durationAnchor,local))}/><span>min</span></label></div><small className="duration-end">End: {taskEnd(edit.start,edit.duration)?.toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})||'—'}</small>{edit.duration<15&&<small className="duration-error">Minimum duration: 15 minutes</small>}</div><label>Preparation before task (minutes)<input type="number" min="0" step="15" value={edit.prep} onChange={e=>setEdit({...edit,prep:+e.target.value})}/></label><label>Outcome / end marker<select value={edit.status} onChange={e=>setEdit({...edit,status:e.target.value})}><option>Planned</option><option>In progress</option><option>Done</option><option>Failed</option><option>Stopped</option></select></label><label>Block height (pixels)<input type="number" min="44" step="any" value={edit.height} onChange={e=>setEdit({...edit,height:+e.target.value})}/></label><label>Color<input type="color" value={edit.color} onChange={e=>setEdit({...edit,color:e.target.value})}/></label></div><label className="inline-label"><input type="checkbox" checked={edit.floating} onChange={e=>setEdit({...edit,floating:e.target.checked})}/> Flexible timing — position is tentative</label><label className="detail-label">Notes & protocol details<textarea aria-label="Notes & protocol details" aria-describedby="task-notes-save-status" ref={notesInput} rows={4} value={edit.notes} placeholder="Cell lines, plate numbers, calculations, handling notes…" onChange={e=>changeTaskNotes(edit.id,e.target.value)} onBlur={finishTaskNotes}/><small id="task-notes-save-status" role="status" className={'task-notes-save-status'+(message.startsWith('NOT SAVED')?' error':'')}>{message.startsWith('NOT SAVED')?'Notes not saved · browser storage needs attention':dirty?'Saving notes automatically…':'Notes save automatically in this browser'}</small></label><div className="checklist-title">Checklist <button type="button" onClick={()=>setEdit({...edit,checklist:[...edit.checklist,{text:'',done:false}]})}>+ Add step</button></div>{edit.checklist.map((c,i)=><div className="checklist-row" key={i}><input type="checkbox" checked={c.done} onChange={e=>setEdit({...edit,checklist:edit.checklist.map((a,j)=>j===i?{...a,done:e.target.checked}:a)})}/><input aria-label="Checklist step" value={c.text} onChange={e=>setEdit({...edit,checklist:edit.checklist.map((a,j)=>j===i?{...a,text:e.target.value}:a)})}/><button type="button" onClick={()=>setEdit({...edit,checklist:edit.checklist.filter((_,j)=>i!==j)})}>×</button></div>)}<div className="detail-actions"><button type="button" disabled={!projectName(edit.project)} onClick={()=>{update({...data,tasks:data.tasks.map(t=>projectName(t.project)===projectName(edit.project)?{...t,color:edit.color}:t)});setMessage('Project color updated')}}>Apply color to project</button><button type="button" onClick={()=>{const ids=new Set([edit.id]);for(let i=0;i<data.tasks.length;i++)data.edges.forEach(e=>{if(ids.has(e.from))ids.add(e.to)});update({...data,tasks:data.tasks.map(t=>ids.has(t.id)?{...t,color:edit.color}:t)});setMessage('Branch color updated')}}>Apply color downstream</button></div><div className="modal-footer"><button type="button" className="danger" onClick={()=>{if(confirm('Delete this task and its connections?'))remove(edit.id)}}>Delete task</button><button className="primary" type="submit" disabled={edit.duration<15||!taskEnd(edit.start,edit.duration)}>Save task</button></div></form></div>}
 {noteEdit&&<div className="overlay" onClick={()=>setNoteEdit(null)}><form className="modal note-modal" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();saveNote(noteEdit)}}>
  <div className="modal-heading"><h2><MessageCircle size={20}/> Ask & discuss</h2><button type="button" onClick={()=>setNoteEdit(null)} aria-label="Close"><X size={18}/></button></div>
  <p className="note-modal-hint">{noteEdit.pinned===false?'This reminder appears only in the Ask & discuss list.':'A small reminder on your canvas, with no duration or block-size settings.'}</p>
  <textarea autoFocus required rows={5} placeholder="Ask B about reagent C, pick up supplies, follow up with a colleague…" value={noteEdit.text} onChange={e=>setNoteEdit({...noteEdit,text:e.target.value})}/>
  <div className="note-modal-tools"><label>Note color</label><div className="note-swatches">{noteColors.map(c=><button type="button" key={c} className={noteEdit.color===c?'active':''} style={{background:c}} onClick={()=>setNoteEdit({...noteEdit,color:c})} aria-label={'Choose note color '+c}/>)}</div></div>
  <label className="inline-label"><input type="checkbox" checked={noteEdit.pinned!==false} onChange={e=>{const location=makeNote();setNoteEdit({...noteEdit,pinned:e.target.checked,at:e.target.checked?(noteEdit.at||location.at):undefined,y:e.target.checked?(noteEdit.y??location.y):undefined})}}/> Pin on canvas</label>
  {noteEdit.pinned!==false&&<label className="detail-label note-anchor">Place near this date/time on the canvas (not a deadline)<input type="datetime-local" value={noteEdit.at||''} onChange={e=>setNoteEdit({...noteEdit,at:e.target.value})}/></label>}
  <label className="inline-label"><input type="checkbox" checked={noteEdit.done} onChange={e=>setNoteEdit({...noteEdit,done:e.target.checked})}/> Discussed / handled</label>
  <div className="modal-footer"><button type="button" className="danger" onClick={()=>{if(dataRef.current.questions.some(q=>q.id===noteEdit.id)){update({...dataRef.current,questions:dataRef.current.questions.filter(q=>q.id!==noteEdit.id)})}setNoteEdit(null)}}>Delete note</button><button type="submit" className="primary">Save note</button></div>
 </form></div>}
 {badgeEdit&&<div className="overlay" onClick={()=>setBadgeEdit(null)}><form className="modal tag-modal badge-editor" role="dialog" aria-modal="true" aria-label="Custom task tag" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setBadgeEdit(null)}}} onSubmit={e=>{e.preventDefault();if(badgeEdit.text.trim())applyBadge(badgeEdit.ids,{text:badgeEdit.text,color:badgeEdit.color})}}><div className="modal-heading"><h2>Custom task tag</h2><button type="button" aria-label="Close" onClick={()=>setBadgeEdit(null)}><X size={18}/></button></div><p className="badge-editor-hint">{badgeEdit.ids.length===1?'Replace the priority badge on this task.':`Apply the same label and color to all ${badgeEdit.ids.length} selected tasks.`} Original priorities are retained for restoration.</p><label className="detail-label">Tag label<input autoFocus required maxLength={60} placeholder="A1, Boss, Tentative…" value={badgeEdit.text} onChange={e=>setBadgeEdit({...badgeEdit,text:e.target.value})}/></label><div className="badge-color-row"><label>Tag color<input type="color" aria-label="Tag color" value={badgeEdit.color} onChange={e=>setBadgeEdit({...badgeEdit,color:e.target.value})}/></label><span className="badge-preview" style={{background:badgeEdit.color,color:badgeTextColor(badgeEdit.color)}}>{badgeEdit.text.trim()||'Preview'}</span></div><div className="badge-swatches">{['#627b96',...colors,'#e9cb77','#f2e9df'].map(color=><button key={color} type="button" aria-label={`Use color ${color}`} aria-pressed={badgeEdit.color.toLowerCase()===color} title={color} style={{background:color}} onClick={()=>setBadgeEdit({...badgeEdit,color})}/>)}</div><div className="modal-footer"><button type="button" onClick={()=>setBadgeEdit(null)}>Cancel</button><button type="submit" className="primary" disabled={!badgeEdit.text.trim()}>Apply to {badgeEdit.ids.length===1?'task':badgeEdit.ids.length+' tasks'}</button></div></form></div>}
 {tagEdit&&<div className="overlay" onClick={()=>setTagEdit(null)}><form className="modal tag-modal" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();if(!tagEdit.text.trim()){setMessage("Enter or choose a tag first");return;}const existing=dataRef.current.tags||[];update({...dataRef.current,tags:existing.some(t=>t.id===tagEdit.id)?existing.map(t=>t.id===tagEdit.id?{...tagEdit,text:tagEdit.text.trim()}:t):[...existing,{...tagEdit,text:tagEdit.text.trim()}]});setTagEdit(null)}}><div className="modal-heading"><h2>Task tag</h2><button type="button" onClick={()=>setTagEdit(null)} aria-label="Close"><X size={18}/></button></div><label className="detail-label">Choose a reusable tag<select value={tagSuggestions.some(t=>t.text===tagEdit.text)?tagEdit.text:""} onChange={e=>{const choice=tagSuggestions.find(t=>t.text===e.target.value);if(choice)setTagEdit({...tagEdit,text:choice.text,color:choice.color})}}><option value="">Choose existing / suggested tag…</option>{tagSuggestions.map(t=><option key={t.text} value={t.text}>{t.text}</option>)}</select></label><label className="detail-label" style={{marginTop:14}}>Or type a new tag<input autoFocus maxLength={140} value={tagEdit.text} onChange={e=>setTagEdit({...tagEdit,text:e.target.value})}/></label><div className="fields tag-fields"><label>Attached task<select value={tagEdit.taskId||data.tasks[0]?.id||""} onChange={e=>setTagEdit({...tagEdit,taskId:e.target.value})}>{data.tasks.map(t=><option key={t.id} value={t.id}>{t.title} · {fmt(new Date(t.start))}</option>)}</select></label><label>Shape<select value={tagEdit.shape} onChange={e=>setTagEdit({...tagEdit,shape:e.target.value as Tag['shape']})}><option value="flag">Flag</option><option value="pill">Rounded label</option><option value="diamond">Diamond</option></select></label><label>Color<input type="color" value={tagEdit.color} onChange={e=>setTagEdit({...tagEdit,color:e.target.value})}/></label></div><div className="modal-footer"><button className="danger" type="button" onClick={()=>{update({...dataRef.current,tags:(dataRef.current.tags||[]).filter(t=>t.id!==tagEdit.id)});setTagEdit(null)}}>Delete tag</button><button className="primary" type="submit">Save label</button></div></form></div>}
 {history&&<div className="overlay" onClick={()=>setHistory(false)}><section className="modal archives" onClick={e=>e.stopPropagation()}><div className="modal-heading"><h2>Weekly archive</h2><button onClick={()=>setHistory(false)} aria-label="Close"><X/></button></div><p>Every snapshot stores a complete, restorable copy of the planner database at that moment: all tasks, dates, connections, checklists, notes, priorities, tags and questions. The HTML is an additional read-only visual record. Snapshots remain in this browser unless you export their JSON backups.</p><button className="primary" onClick={()=>save('Manual snapshot · '+new Date().toLocaleString())}>Save snapshot now</button>{archives.length===0&&<p>No snapshots yet.</p>}{archives.map(a=><div className="archive-row" key={a.id}><div><strong>{a.week}</strong><small>{a.label} · {new Date(a.created).toLocaleString()}</small></div><button onClick={()=>{setArchiveView(a);setHistory(false)}}>View</button><button onClick={()=>download(`planner-${a.week}.html`,a.html,'text/html')}>Visual HTML</button><button onClick={()=>download(`planner-${a.week}.json`,JSON.stringify({version:1,data:a.data,archives:[]}))}>Full database JSON</button></div>)}</section></div>}
 {archiveView&&<div className="overlay" onClick={()=>setArchiveView(null)}><section className="modal archive-preview" onClick={e=>e.stopPropagation()}><div className="modal-heading"><h2>Snapshot · {archiveView.week}</h2><button onClick={()=>setArchiveView(null)} aria-label="Close"><X/></button></div><p>Read-only visual record. The full database is also preserved: {archiveView.data.tasks.length} tasks, {archiveView.data.edges.length} connections, {(archiveView.data.tags||[]).length} tags and {archiveView.data.questions.length} questions. Restoring it replaces the active planner after first saving a safety snapshot.</p><iframe title="Saved weekly record" sandbox="" srcDoc={archiveView.html}/><button onClick={async()=>{if(confirm('Restore this snapshot? Current work will be snapshotted first.')&&await save('Before restore')){update(archiveView.data);setArchiveView(null)}}}>Restore this snapshot</button></section></div>}
 {help&&<div className="overlay" onClick={()=>setHelp(false)}><section className="modal" onClick={e=>e.stopPropagation()}><div className="modal-heading"><h2>A little guide</h2><button onClick={()=>setHelp(false)}><X/></button></div><ul className="guide"><li>Drag on empty canvas to draw a task with its duration and height, or double-click to create a standard block. The selected color automatically advances after creation.</li><li>Ask & discuss notes are small floating reminders on the canvas. Click Pin note and then click the canvas to place one, or type in the quick-capture field below the canvas. Drag a note to move it without expanding; hover continuously for 5 seconds or click to expand, double-click to edit, and mark it discussed when finished. Notes have no duration or block size.</li><li>Alt + drag from one task to another to draw a connection with a live preview. Alt + Shift + drag also copies the source task color to the destination. A two-color connection fades smoothly between both task colors.</li><li>Drag a block to move it, or select one or more tasks and use the arrow keys (left/right: 15 minutes; up/down: 12 vertical units). With no task selected, the arrow keys navigate normally. Drag its right edge to change duration, its bottom edge to change height, or its bottom-right corner to resize both diagonally. For more vertical room, drag near the top or bottom edge and the canvas scrolls automatically; grouped tasks keep their relative positions.</li><li>Click a task once to select it, then press 1–5 to assign its priority instantly: 1 = Critical (highest), 2 = High, 3 = Normal, 4 = Low, 5 = Someday. The priority appears on the task. Right-click its badge to convert it to a custom colored tag, edit it, or restore the original priority. If multiple tasks are selected, the badge menu applies to the whole selection.</li><li>Choose By color in the sidebar to show or hide tasks by their color. Click Add tag, then click a task to attach a label that follows the task; double-click a tag to edit its text, shape or color.</li><li>Right-click and drag across task boxes to select multiple tasks. Shift + right-drag adds to the selection. Right-click without dragging opens the actions menu; use scrollbars to pan.</li><li>Shift + drag left on a block to add preparation. Drag the faint preparation region to adjust it.</li><li>Select a task, click Connect, then click its next step. Check Potential for a dashed arrow. Click an arrow to select it, then press Delete or Backspace to remove it. Select a task and press Delete/Backspace to remove the task. Both operations support Undo.</li><li>Click the highlighted 0/2-style checklist counter on a task to check off, rename, add, or remove steps immediately. Projects are optional: blank projects stay hidden, while named projects get colored labels. Click the document mark on a task to open its notes and protocol details. Notes save automatically as you type; other task fields still use Save task. Double-click a task for full notes, checklist, color and outcome settings. Failed or stopped tasks fade all downstream tasks; changing the outcome restores them.</li><li>Use Week, 3 days (yesterday/today/tomorrow), or Day and zoom controls. Ctrl + scroll inside the canvas to zoom horizontally; Ctrl + Shift + scroll zooms horizontally and vertically around the cursor. Shift + scroll alone keeps its regular behavior. The panels outside the canvas keep their size. Reset view shows the current Monday–Friday workweek at 100% zoom; scroll right to reach Saturday and Sunday. Task labels show start–end times followed by duration. Overnight reveals the hidden 9 pm–7 am hours.</li><li>Snapshots preserve the complete database (tasks, connections, tags, notes and checklists), plus a separate visual HTML record. Automatic weekly snapshots are captured on the next visit or edit after a week changes.</li><li>Your data stays in this browser. Export backups regularly and before clearing browser data. Import a backup to move to another computer.</li></ul></section></div>}
 {timeBlockEdit&&<div className="overlay" onClick={()=>setTimeBlockEdit(null)}>
  <form className="modal time-block-modal" onClick={e=>e.stopPropagation()} onSubmit={e=>{
   e.preventDefault();
   if(!timeBlockEdit.title.trim()||new Date(timeBlockEdit.end).getTime()<=new Date(timeBlockEdit.start).getTime()){setMessage('Give the time block a name and an end after its start');return}
   const normalized={...timeBlockEdit,title:timeBlockEdit.title.trim()};
   update({...dataRef.current,timeBlocks:(dataRef.current.timeBlocks||[]).map(b=>b.id===normalized.id?normalized:b)});
   setTimeBlockEdit(null);
  }}>
   <div className="modal-heading"><span>RESERVED TIME · FULL-HEIGHT BACKGROUND</span><button type="button" aria-label="Close" onClick={()=>setTimeBlockEdit(null)}><X size={20}/></button></div>
   <input className="title-input" required aria-label="Time block name" autoFocus onFocus={e=>{if(e.currentTarget.value==='Untitled time block')e.currentTarget.select()}} value={timeBlockEdit.title} onChange={e=>setTimeBlockEdit({...timeBlockEdit,title:e.target.value})}/>
   <p className="time-block-hint">This shaded band sits behind tasks, notes, tags, and arrows. Its label stays near the timeline ruler when you scroll vertically.</p>
   <div className="fields">
    <label>Start<input required type="datetime-local" value={timeBlockEdit.start} onChange={e=>setTimeBlockEdit({...timeBlockEdit,start:e.target.value})}/></label>
    <label>End<input required type="datetime-local" min={timeBlockEdit.start} value={timeBlockEdit.end} onChange={e=>setTimeBlockEdit({...timeBlockEdit,end:e.target.value})}/></label>
    <label>Band color<input type="color" value={timeBlockEdit.color} onChange={e=>setTimeBlockEdit({...timeBlockEdit,color:e.target.value})}/></label>
   </div>
   <label className="detail-label" style={{marginTop:14}}>Optional details<textarea rows={3} placeholder="e.g. Lab meeting, unavailable for hands-on tasks" value={timeBlockEdit.notes} onChange={e=>setTimeBlockEdit({...timeBlockEdit,notes:e.target.value})}/></label>
   {new Date(timeBlockEdit.end).getTime()<=new Date(timeBlockEdit.start).getTime()&&<p className="time-block-error">End must be later than start.</p>}
   <div className="modal-footer"><button type="button" className="danger" onClick={()=>{update({...dataRef.current,timeBlocks:(dataRef.current.timeBlocks||[]).filter(b=>b.id!==timeBlockEdit.id)});setTimeBlockEdit(null)}}>Delete time block</button><button className="primary" type="submit" disabled={!timeBlockEdit.title.trim()||new Date(timeBlockEdit.end).getTime()<=new Date(timeBlockEdit.start).getTime()}>Save time block</button></div>
  </form>
 </div>}
 </div>;
}
function esc(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))}
