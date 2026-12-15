import {defineAsyncComponent,defineComponent,h,shallowRef,onBeforeUnmount} from 'vue';
import type {Component} from 'vue';
type RoomView={open?:(id:string)=>void;openWaiting?:(id:string)=>void;enter?:(kind:string)=>void;handleBack?:()=>boolean};
/** Keep the room's imperative navigation available while its code downloads. */
export function asyncGameRoom(loader:()=>Promise<Component|{default:Component}>) {
  return defineComponent({inheritAttrs:false,setup(_,{attrs,slots,expose}){
    const current=shallowRef<Component>();let room:RoomView|undefined;
    const pending:Array<{method:'open'|'openWaiting'|'enter';value:string}>=[];
    const call=(method:'open'|'openWaiting'|'enter',value:string)=>{if(room?.[method])room[method]!(value);else pending.push({method,value});};
    const capture=(instance:unknown)=>{room=(instance||undefined) as RoomView|undefined;if(room?.open){for(const {method,value}of pending.splice(0))room[method]?.(value);}};
    expose({open:(id:string)=>call('open',id),openWaiting:(id:string)=>call('openWaiting',id),enter:(kind:string)=>call('enter',kind),handleBack:()=>room?.handleBack?.()??false});
    onBeforeUnmount(()=>{pending.length=0;room=undefined;});
    const load=()=>defineAsyncComponent({loader,delay:120,timeout:30000,
      loadingComponent:defineComponent({setup:()=>()=>h('p',{role:'status',class:'surface'},'正在加载游戏房间…')}),
      errorComponent:defineComponent({setup:()=>()=>h('section',{role:'alert',class:'surface'},[
        h('p','游戏房间资源暂时加载失败，请重试。'),h('button',{type:'button',onClick:()=>{current.value=load();}},'重新加载房间')])})});
    current.value=load();return()=>h(current.value!,{...attrs,ref:capture},slots);
  }});
}
