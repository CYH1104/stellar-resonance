import {afterEach,expect,it,vi} from 'vitest';
import {defaults} from '../src/domain/story';
import {newWorldEntry} from '../src/domain/worldbooks';
import {defaultUserPersonaReferences,userPersonaGenerationContext} from '../src/domain/userPersonaGeneration';
import {HttpGateway} from '../src/gateway/http';
afterEach(()=>vi.unstubAllGlobals());
it('projects only enabled bound lore and the selected preset, respecting independent switches',()=>{
 const preferences=defaults(),entry={...newWorldEntry(),title:'规则',content:'BOUND_LORE'};
 preferences.worldbooks=[{id:'bound',name:'参考书',entries:[entry,{...entry,id:'off',enabled:false,content:'DISABLED_LORE'}]},{id:'other',name:'不绑定',entries:[{...entry,content:'UNBOUND_LORE'}]}] as any;
 preferences.presets=[{id:'on',setId:'chosen',name:'写作',enabled:true,content:'CHOSEN_PRESET'},{id:'off',setId:'chosen',name:'停用',enabled:false,content:'DISABLED_PRESET'},{id:'other',setId:'other',name:'其他',enabled:true,content:'OTHER_PRESET'}];
 expect(defaultUserPersonaReferences()).toEqual({worldbooks:true,preset:false});
 for(const worldbooks of [false,true])for(const preset of [false,true]){
  const context=userPersonaGenerationContext({worldbooks,preset},preferences,['bound'],'chosen'),text=JSON.stringify(context);
  expect(context.kind).toBe('user');expect(text.includes('BOUND_LORE')).toBe(worldbooks);expect(text.includes('CHOSEN_PRESET')).toBe(preset);
  for(const absent of ['DISABLED_LORE','UNBOUND_LORE','DISABLED_PRESET','OTHER_PRESET','userPersonaId'])expect(text).not.toContain(absent);
 }
 entry.content='x'.repeat(180001);expect(()=>userPersonaGenerationContext({worldbooks:true,preset:false},preferences,['bound'],'chosen')).toThrow('18');
});
it('sends user context under userGeneration and keeps NPC transport compatible',async()=>{
 const request=vi.fn().mockResolvedValue(Response.json({persona:{name:'测试'}}));vi.stubGlobal('fetch',request);
 const gateway=new HttpGateway(),profile=defaults().profiles[0],signal=new AbortController().signal;
 const user={kind:'user' as const,worldbooks:true,preset:true,worldbookEntries:[{book:'书',title:'条目',content:'LOCAL'}],presetEntries:[{name:'风格',content:'STYLE'}]};
 await gateway.assistPersona('角色',{name:'玩家',appearance:'',personality:'',background:''},profile,'synthetic',signal,user);
 let body=JSON.parse(request.mock.calls[0][1].body);expect(body.userGeneration).toEqual(user);expect(body).not.toHaveProperty('npcGeneration');
 request.mockResolvedValue(Response.json({persona:{name:'NPC'}}));const npc={...user,kind:'npc' as const};
 await gateway.assistPersona('角色',{name:'NPC',appearance:'',personality:'',background:''},profile,'synthetic',signal,npc);
 body=JSON.parse(request.mock.calls[1][1].body);expect(body.npcGeneration).toEqual(npc);expect(body).not.toHaveProperty('userGeneration');
});
