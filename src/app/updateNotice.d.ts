export function createUpdateNotice(exportBackup:()=>Promise<boolean>):{
  update(data:{serverNow:number,notice:{id:string,scheduledAt:number,phase:'scheduled'|'deploying'|'complete'|'cancelled',refresh:boolean}|null}):void;
  destroy():void;
};
