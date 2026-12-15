import {prepareSnapshotSync,serializeSnapshotSync} from './snapshotValidation';
import {saveFailureLocation} from '../domain/story';
self.onmessage=event=>{try{if(event.data.operation==='serialize'){self.postMessage({ok:true,text:serializeSnapshotSync(event.data.value,event.data.cloud)});return;}const {safe,rows}=prepareSnapshotSync(event.data);self.postMessage({ok:true,safe,rows:[...rows]});}catch(error){self.postMessage({ok:false,message:error instanceof Error?error.message:'存档校验失败',location:saveFailureLocation(error)});}};
