import {expect,it} from 'vitest';
import {builtinOutput} from '../src/domain/builtinOutput';
import {applyRegexRules,cleanRegexRules} from '../src/domain/regex';
it('never exposes comments, unclosed planning or executable document contents',()=>{
 expect(builtinOutput('<!-- draft: hidden -->正文<preparation>secret').prose).toBe('正文');
 expect(builtinOutput('```\n<!DOCTYPE html><html><script>alert(1)</script><body>正文</body></html>\n```').prose).toBe('正文');
});
it('retains surrounding prose and routes nested details without duplicating it',()=>{
 const out=builtinOutput('前<details><summary>小剧场</summary>甲<details><summary>副标题</summary>乙</details></details>后');
 expect(out.prose).toBe('前后');expect(out.blocks).toEqual([{kind:'theater',title:'小剧场',text:'甲副标题乙'}]);
 expect(builtinOutput('<details><summary>草稿自检</summary>secret</details>正文').blocks).toEqual([]);
});
it('keeps safe styled details in HTML mode while filtering hidden reasoning blocks',()=>{
 const source='<details open><summary>状态卡</summary><progress value="4" max="8"></progress><svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="gold"></circle></svg></details><details><summary>思考计划</summary>secret</details>';
 const output=builtinOutput(source,false,true);
 expect(output.blocks).toEqual([]);expect(output.prose).toContain('<details open>');expect(output.prose).toContain('<progress');expect(output.prose).toContain('<svg');expect(output.prose).not.toContain('secret');
});
it('shows status as presentation without mutating variables and tolerates missing content closures',()=>{
 const out=builtinOutput('<content>正文<glass_status>[Time|下午][Mood|平静]</glass_status>');
 expect(out.prose).toBe('正文');expect(out.blocks[0].text).toBe('Time：下午\nMood：平静\n');
});
it('blocks display HTML injection but retains deletion and prompt-side transformations',()=>{
 const rules=cleanRegexRules([{findRegex:'正文',replaceString:'<div>美化</div>',placement:[2]},{findRegex:'隐藏',replaceString:'',placement:[2]}]);
 expect(applyRegexRules('正文隐藏',rules,{placement:2,scope:'display'}).text).toBe('正文');
 expect(applyRegexRules('正文',rules,{placement:2,scope:'prompt'}).text).toBe('<div>美化</div>');
});
it('allows sandbox HTML regex only when its per-rule flag is enabled',()=>{
 const source='状态内容',template='<details><summary>$1</summary></details>';
 const blocked=cleanRegexRules([{findRegex:'(状态内容)',replaceString:template,placement:[2],markdownOnly:true}]);
 const allowed=cleanRegexRules([{findRegex:'(状态内容)',replaceString:template,placement:[2],markdownOnly:true,allowSandboxHtml:true}]);
 expect(applyRegexRules(source,blocked,{placement:2,scope:'display'}).text).toBe(source);
 expect(applyRegexRules(source,allowed,{placement:2,scope:'display'}).text).toBe('<details><summary>状态内容</summary></details>');
});
it('legacy or truncated platform state is hidden even when stored inside old prose',()=>{
 for(const tag of ['status','SR_STATE','UpdateVariable'])expect(builtinOutput('正文<'+tag+'>{"affinity":').prose).toBe('正文');
 expect(builtinOutput('正文<status>{"event":"隐藏"}</status><done>').prose).toBe('正文');
 expect(builtinOutput('正文<UnknownDisplay>保留未知内容</UnknownDisplay>').prose).toContain('保留未知内容');
});
