export const DEFAULT_IMAGE_TIMEOUT_SECONDS=180;
export function imageTimeoutSeconds(value:unknown):number {
 if(value===undefined)return DEFAULT_IMAGE_TIMEOUT_SECONDS;
 if(!Number.isInteger(value)||Number(value)<30||Number(value)>1800)throw Error('生图超时等待须为30～1800秒的整数。');
 return Number(value);
}
