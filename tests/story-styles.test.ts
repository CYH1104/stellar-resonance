import {it,expect} from 'vitest';
import {cleanRegexRules,applyRegexRules,type RegexContext} from '../src/domain/regex';
import {storyStyles} from '../src/domain/storyStyles';
const ctx:RegexContext={scope:'display',placement:2,depth:1,user:'<姓名>'};
const rule={findRegex:'<memo>(.*?)</memo>',replaceString:'<style>.a{color:red}</style><div class="a">$1</div>',markdownOnly:true};
function styles(text:string,changes={},context:RegexContext=ctx){
 return storyStyles(text,cleanRegexRules([{...rule,...changes}]),context,false,[],()=>{}).flatMap(c=>c.ranges);
}
it('styles repeated matches anywhere and respects the first matching style',()=>{
 const source='前<memo>甲</memo>中<memo>乙</memo>后';
 const rules=cleanRegexRules([rule,{...rule,replaceString:'<p>$1</p>'}]);
 const result=storyStyles('<story>'+source+'</story>',rules,ctx,false,[],()=>{});
 expect(result[0].ranges.map(r=>source.slice(r.start,r.end))).toEqual(['<memo>甲</memo>','<memo>乙</memo>']);
 expect(result[0].ranges[1].html).toContain('>乙</div>');
 expect(applyRegexRules(source,rules,ctx).text).toBe(source);
 expect(applyRegexRules(source,rules,{...ctx,scope:'prompt'}).text).toBe(source);
});
it('accepts unrelated structures, named groups, trims and escaped text',()=>{
 const other={findRegex:'/【(?<key>.*?)=(.*?)】/g',trimStrings:['!'],replaceString:'<section style="color:red">{{user}} $<key> $2</section>'};
 expect(styles('【题!=A&B】',other)[0].html).toBe('<section style="color:red">&lt;姓名&gt; 题 A&amp;B</section>');
 expect(styles('早安',{findRegex:'早安',replaceString:'<p>{{match}}</p>'})[0].html).toBe('<p>早安</p>');
});
it('accepts folded status markup and static SVG but rejects active or external markup',()=>{
 expect(styles('【状态：稳定】',{findRegex:'【(.*?)】',replaceString:'<details open><summary>$1</summary><progress value="4" max="8"></progress><svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="gold"></circle></svg></details>'})).toHaveLength(1);
 for(const replaceString of ['<details onclick="run()"><summary>$1</summary></details>','<svg><foreignObject>$1</foreignObject></svg>','<img src="https://example.test/x.png" alt="$1">'])expect(styles('【状态】',{findRegex:'【(.*?)】',replaceString})).toEqual([]);
});
it('requires eligible visible prose and data in text nodes',()=>{
 const text='<memo>甲</memo>';
 for(const change of [{disabled:true},{maxDepth:0},{minDepth:2},{placement:[1]},{markdownOnly:false,promptOnly:true},{findRegex:'('}])expect(styles(text,change)).toEqual([]);
 for(const context of [{...ctx,edited:true},{...ctx,scope:'prompt' as const},{...ctx,placement:7}])expect(styles(text,{},context)).toEqual([]);
 for(const replaceString of ['<div>固定</div>','<div title="$1">$1</div>','<style>p{color:$1}</style><p>$1</p>','<p onclick="fn()">$1</p>','<script>$1</script>','<p>$9</p>'])expect(styles(text,{replaceString})).toEqual([]);
 for(const tag of ['status','think','SR_STATE','div','script','theater'])expect(styles(`<${tag}>${text}</${tag}>`)).toEqual([]);
 expect(styles('<memo>甲')).toEqual([]);
});
