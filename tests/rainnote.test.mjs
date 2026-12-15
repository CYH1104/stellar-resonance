import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildMessages,StoryDecoder} from '../server/ai.mjs';
import {continuedMessages,repairedMessages} from '../server/story-stream.mjs';
import {rainnoteCard,rainnotePattern,storyWithoutRainnote} from '../src/domain/rainnote.ts';
import {cleanRegexRules} from '../src/domain/regex.ts';
import {terminalSocialSignal,terminalClaimNeedsReview} from '../src/domain/terminalAuto.ts';
const card=JSON.parse(await readFile(new URL('../server/example/feature-demo.json',import.meta.url),'utf8'));
const note='<rainnote>\n[Header|《晨光》|窗外]\n[Raindrop|好友申请已发，邀请入群，好感度增加]\n[Quote|你好|Hello]\n</rainnote>';
const prose='我推开了教室的门。',text=note+'\n'+prose;
const prompt={id:'one',name:'改名后',enabled:true,content:note,role:'system',position:'after'};
const request={persona:{name:'玩家'},input:'进门',history:[],opening:'',presets:[],memories:[],state:{player:{id:'player',name:'玩家',present:true},characters:[]},promptEntries:[prompt]};
test('an imported header changes only the preset entry, never the server instructions',()=>{
 const control='ordinary preset entry';
 for(const opts of [{},{stateEnabled:false},{stateSeparate:true},{generationType:'regenerate'},{generationType:'continue'}]){
  const build=content=>buildMessages(card,{...request,...opts,requestId:'same-request',promptEntries:[{...prompt,content}]});
  const built=build(note),reference=build(control);
  const replaceEntry=m=>m.content===control?{...m,content:note}:m;
  assert.equal(built.messages.filter(m=>m.content===note).length,1);
  assert.deepEqual(built.messages,reference.messages.map(replaceEntry));
  assert.deepEqual(continuedMessages(built.messages,text,'player'),continuedMessages(reference.messages,text,'player').map(replaceEntry));
  const repair=repairedMessages(built.messages,text,built.card,built.state);
  assert.equal(repair.find(m=>m.role==='assistant').content,prose);
 }
 for(const entry of [{...prompt,enabled:false},{...prompt,triggers:['regenerate']}]){
  const built=buildMessages(card,{...request,promptEntries:[entry]});
  assert.ok(built.messages.every(m=>!m.content.includes('<rainnote>')));
 }
});
const context={placement:2,scope:'display'};
const [rule]=cleanRegexRules([{findRegex:rainnotePattern,replaceString:'<style>.title{color:red}</style><div class="title">$1 $2 $3 $4 $5</div>',markdownOnly:true,placement:[2]}]);
test('streamed complete header gets an isolated card with escaped text, preserves calendar and prose',()=>{
 const decoder=new StoryDecoder();let output='';for(const char of text)output+=decoder.push(char);
 assert.equal(rainnoteCard(output,[rule],context).body,prose);
 const html=rainnoteCard(text.replace('窗外','<img src=x> & $1'),[rule],context).html;assert.ok(html.includes('&lt;img src=x&gt; &amp; $1'));
 assert.equal(storyWithoutRainnote('【今天|教室|晴|静】\n'+text),'【今天|教室|晴|静】\n\n'+prose);
 for(const input of [prose+text,note.slice(0,-1),text.replace('Hello',' ')]){assert.equal(storyWithoutRainnote(input),input);assert.equal(rainnoteCard(input,[rule],context),undefined);}
});
test('story wrappers around the header survive streaming and do not promote mid-story notes',()=>{
 for(const tag of ['content','story','maintext','正文']){
  const decoder=new StoryDecoder();let output='';
  for(const ch of `<${tag}>${text}</${tag}>`)output+=decoder.push(ch);
  const card=rainnoteCard(output,[rule],context);
  assert.ok(card?.html.includes('晨光'));
  assert.equal(card.body,`<${tag}>\n${prose}</${tag}>`);
  assert.equal(storyWithoutRainnote(output),card.body);
  for(const prefix of [`<${tag}>${prose}`,'<details>','<script>','```html\n'])assert.equal(rainnoteCard(prefix+text,[rule],context),undefined);
 }
});
test('disabled, unsafe, unrelated and out of scope rules never provide a card',()=>{
 for(const changes of [{disabled:true},{promptOnly:true},{findRegex:'.*'},{maxDepth:0},{replaceString:rule.replaceString+'<script>bad()</script>'},{replaceString:rule.replaceString.replace('class','onclick')},{replaceString:rule.replaceString.replace('red','$3')}])assert.equal(rainnoteCard(text,[{...rule,...changes}],{...context,depth:2}),undefined);
 for(const c of [{placement:1,scope:'display'},{placement:2,scope:'prompt'},{...context,edited:true}])assert.equal(rainnoteCard(text,[rule],c),undefined);
});
test('author chatter never starts terminal actions, real story signals still work',()=>{
 const variant={text,status:'complete'},s={turns:[{selected:0,variants:[variant]}]};
 assert.equal(storyWithoutRainnote(text),prose);assert.equal(terminalSocialSignal(s,0),false);assert.equal(terminalClaimNeedsReview(s,0),false);assert.equal(variant.text,text);
 variant.text+='好友申请已发';assert.ok(terminalSocialSignal(s,0)&&terminalClaimNeedsReview(s,0));
});
