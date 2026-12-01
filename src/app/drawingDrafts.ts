import {reactive} from 'vue';
import type {DrawingStroke} from '../domain/drawingGame';
import {retainBackupFlusher} from './backupFlushers';
/** Uncommitted drawings outlive terminal components and session navigation. */
export const drawingDrafts=reactive(new Map<string,DrawingStroke[]>());
let release:(()=>void)|undefined;
const beforeUnload=(e:BeforeUnloadEvent)=>{if(drawingDrafts.size){e.preventDefault();e.returnValue='';}};
export function keepDrawingDraft(key:string,strokes:DrawingStroke[]){
 drawingDrafts.set(key,strokes);
 if(!release){release=retainBackupFlusher(async()=>{if(drawingDrafts.size)throw Error('你画我猜有未保存的笔画，请返回原存档的画局重试保存，当前草稿仍然保留。');},100);if(typeof window!=='undefined')window.addEventListener('beforeunload',beforeUnload);}
}
export function releaseDrawingDraft(key:string){drawingDrafts.delete(key);if(!drawingDrafts.size){release?.();release=undefined;if(typeof window!=='undefined')window.removeEventListener('beforeunload',beforeUnload);}}

/** Called only after an explicit session deletion has committed. */
export function releaseSessionDrawingDrafts(sessionId:string){for(const key of [...drawingDrafts.keys()])if(key.startsWith(sessionId+'/'))releaseDrawingDraft(key);}
