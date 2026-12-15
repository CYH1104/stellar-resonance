import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildMessages,StoryDecoder} from '../server/ai.mjs';
import {continuedMessages,repairedMessages} from '../server/story-stream.mjs';
import {rainnoteInstruction} from '../server/state-protocol.mjs';
import {rainnoteCard,rainnotePattern,storyWithoutRainnote} from '../src/domain/rainnote.ts';
import {cleanRegexRules} from '../src/domain/regex.ts';
import {terminalSocialSignal,terminalClaimNeedsReview} from '../src/domain/terminalAuto.ts';
const card=JSON.parse(await readFile(new URL('../server/example/feature-demo.json',import.meta.url),'utf8'));
const note='<rainnote>\n[Header|《晨光》|窗外]\n[Raindrop|好友申请已发，邀请入群，好感度增加]\n[Quote|你好|Hello]\n</rainnote>';
const prose='我推开了教室的门。',text=note+'\n'+prose;
const prompt={id:'one',name:'改名后',enabled:true,content:note,role:'system',position:'after'};
const request={persona:{name:'玩家'},input:'进门',history:[],opening:'',presets:[],memories:[],state:{player:{id:'player',name:'玩家',present:true},characters:[]},promptEntries:[prompt]};
const count=msgs=>msgs.filter(m=>m.role==='system'&&m.content===rainnoteInstruction).length;
test('fresh prose only, including separate or disabled state, never repeat on continuation or repair',()=>{
 for(const opts of [{},{stateEnabled:false},{stateSeparate:true},{generationType:'regenerate'}]){
  const built=buildMessages(card,{...request,...opts});assert.equal(count(built.messages),1);
  assert.equal(count(continuedMessages(built.messages,text,'玩家')),0);
  const repair=repairedMessages(built.messages,text,built.card,built.state);assert.equal(count(repair),0);assert.equal(repair.find(m=>m.role==='assistant').content,prose);
 }
 for(const opts of [{generationType:'continue'},{continuation:{mode:'state',partial:text}},{promptEntries:[],input:note},{promptEntries:[{...prompt,enabled:false}]},{promptEntries:[{...prompt,content:'{{lastUserMessage}}'}],input:note},{promptEntries:[{...prompt,triggers:['regenerate']}]},{promptEntries:[{...prompt,content:note.slice(0,-12)}]}])assert.equal(count(buildMessages(card,{...request,...opts}).messages),0);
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
test('disabled, unsafe, unrelated and out of scope rules never provide a card',()=>{
 for(const changes of [{disabled:true},{promptOnly:true},{findRegex:'.*'},{maxDepth:0},{replaceString:rule.replaceString+'<script>bad()</script>'},{replaceString:rule.replaceString.replace('class','onclick')},{replaceString:rule.replaceString.replace('red','$3')}])assert.equal(rainnoteCard(text,[{...rule,...changes}],{...context,depth:2}),undefined);
 for(const c of [{placement:1,scope:'display'},{placement:2,scope:'prompt'},{...context,edited:true}])assert.equal(rainnoteCard(text,[rule],c),undefined);
});
test('author chatter never starts terminal actions, real story signals still work',()=>{
 const variant={text,status:'complete'},s={turns:[{selected:0,variants:[variant]}]};
 assert.equal(storyWithoutRainnote(text),prose);assert.equal(terminalSocialSignal(s,0),false);assert.equal(terminalClaimNeedsReview(s,0),false);assert.equal(variant.text,text);
 variant.text+='好友申请已发';assert.ok(terminalSocialSignal(s,0)&&terminalClaimNeedsReview(s,0));
});
