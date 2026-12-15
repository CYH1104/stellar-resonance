/** Browser build of fflate 0.8.3, distributed under fflate.LICENSE. */
export class Zlib {
  constructor(options: {level: 8; mem: 10}, ondata: (bytes: Uint8Array) => void);
  push(bytes: Uint8Array, final?: boolean): void;
}
