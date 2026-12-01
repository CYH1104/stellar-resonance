import {isPreview,previewStorage} from '../app/previewMode';
type AccountGlobal=typeof globalThis&{__ACADEMY_ACCOUNT__?:{id:string;email:string;dataVersion?:number}};
export function accountDatabase(name:string){if(isPreview())return `academy-preview:${name}`;const account=(globalThis as AccountGlobal).__ACADEMY_ACCOUNT__;return account?`${name}:account:${account.id}${account.dataVersion?':v'+account.dataVersion:''}`:name;}
function key(name:string){const account=(globalThis as AccountGlobal).__ACADEMY_ACCOUNT__;return account?`account:${account.id}:${account.dataVersion?'v'+account.dataVersion+':':''}${name}`:name;}
export const accountStorage={getItem:(name:string)=>(isPreview()?previewStorage:localStorage).getItem(key(name)),setItem:(name:string,value:string)=>(isPreview()?previewStorage:localStorage).setItem(key(name),value),removeItem:(name:string)=>(isPreview()?previewStorage:localStorage).removeItem(key(name))};
