import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_UNDO_STEPS,recordUndoStep,takeUndoStep} from '../src/undoHistory.ts';
test('keeps the five most recent actions, discarding older snapshots',()=>{
 const stack=[];
 for(let i=0;i<8;i++)recordUndoStep(stack,{version:i});
 assert.equal(MAX_UNDO_STEPS,5);
 assert.deepEqual(stack.map(x=>x.version),[3,4,5,6,7]);
});
test('consecutive undo calls restore the most recent change first',()=>{
 const stack=[];
 for(let i=1;i<=5;i++)recordUndoStep(stack,{value:i});
 assert.deepEqual([takeUndoStep(stack)?.value,takeUndoStep(stack)?.value,takeUndoStep(stack)?.value],[5,4,3]);
 assert.equal(stack.length,2);
 assert.equal(takeUndoStep(stack)?.value,2);
 assert.equal(takeUndoStep(stack)?.value,1);
 assert.equal(takeUndoStep(stack),undefined);
});
test('recording a new action after undo adds to current timeline',()=>{
 const stack=[];
 recordUndoStep(stack,{value:'first'});recordUndoStep(stack,{value:'second'});
 assert.deepEqual(takeUndoStep(stack),{value:'second'});
 recordUndoStep(stack,{value:'replacement'});
 assert.deepEqual(stack.map(s=>s.value),['first','replacement']);
});
