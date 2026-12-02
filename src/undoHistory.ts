/** Small in-memory undo history: one entry per committed user edit (maximum five). */
export const MAX_UNDO_STEPS=5;
export function recordUndoStep<T>(stack:T[],previous:T,maxSteps=MAX_UNDO_STEPS):number{
 stack.push(previous);
 if(stack.length>maxSteps)stack.splice(0,stack.length-maxSteps);
 return stack.length;
}
export function takeUndoStep<T>(stack:T[]):T|undefined{
 return stack.pop();
}
