import {accountStorage} from '../storage/accountScope';
import {updateLogDay,validUpdateLogDay} from '../domain/updateLog';
export const updateLogReminderKey='academy:update-log-dismissed:v1';
export function updateLogMuted(now=new Date()):boolean{
 try{const value=JSON.parse(accountStorage.getItem(updateLogReminderKey)||'null');return validUpdateLogDay(value)&&value===updateLogDay(now);}catch{return false;}
}
export function setUpdateLogMuted(muted:boolean,now=new Date()):void{
 if(muted)accountStorage.setItem(updateLogReminderKey,JSON.stringify(updateLogDay(now)));else accountStorage.removeItem(updateLogReminderKey);
}
export function openUpdateLog(){window.dispatchEvent(new Event('academy:open-update-log'));}
