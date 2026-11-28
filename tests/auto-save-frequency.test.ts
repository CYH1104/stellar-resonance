import {it,expect,vi} from 'vitest';
import {effectScope,ref} from 'vue';
import {useAutoSave} from '../src/app/useAutoSave';
it('checkpoints continuous edits at fifteen seconds and saves the tail on leave',async()=>{
 vi.useFakeTimers();const scope=effectScope(),value=ref(''),saved:string[]=[];
 const auto=scope.run(()=>useAutoSave(value,async()=>{saved.push(value.value);}))!;
 try{for(let i=0;i<20;i++){value.value+='x';await vi.advanceTimersByTimeAsync(1000);}expect(saved).toHaveLength(1);expect(saved[0]).toHaveLength(15);await auto.flush();expect(saved.at(-1)).toHaveLength(20);}finally{scope.stop();vi.useRealTimers();}
});
it('waits for a fresh pause after edits arrive during an automatic write',async()=>{
 vi.useFakeTimers();const scope=effectScope(),value=ref('');let release!:()=>void;
 const save=vi.fn(()=>new Promise<void>(resolve=>{release=resolve;}));const auto=scope.run(()=>useAutoSave(value,save))!;
 try{value.value='first';await vi.advanceTimersByTimeAsync(2000);value.value='second';release();await vi.advanceTimersByTimeAsync(1500);expect(save).toHaveBeenCalledTimes(1);await vi.advanceTimersByTimeAsync(500);expect(save).toHaveBeenCalledTimes(2);release();await auto.flush();}finally{scope.stop();vi.useRealTimers();}
});
it('retains failed changes for an explicit retry without a background retry loop',async()=>{
 vi.useFakeTimers();const scope=effectScope(),value=ref(''),save=vi.fn().mockRejectedValueOnce(Error('disk full')).mockResolvedValue(true);const auto=scope.run(()=>useAutoSave(value,save))!;
 try{value.value='keep';await vi.advanceTimersByTimeAsync(2000);expect(auto.error.value).toBe('disk full');await vi.advanceTimersByTimeAsync(60000);expect(save).toHaveBeenCalledTimes(1);await auto.flush();expect(save).toHaveBeenCalledTimes(2);expect(auto.error.value).toBe('');}finally{scope.stop();vi.useRealTimers();}
});
