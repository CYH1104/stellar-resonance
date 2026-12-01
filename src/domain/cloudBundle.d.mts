export const bundleSchema:string;
export const bundleThreshold:number;
export const bundleChunkBytes:number;
export const bundleMaxBytes:number;
export function digest(bytes:Uint8Array):string;
export function gitBlobSha(bytes:Uint8Array):string;
export function bytesBase64(bytes:Uint8Array):string;
