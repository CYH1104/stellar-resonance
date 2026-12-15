import {storyStyles} from './storyStyles';
import {applyRegexRules} from './regex';
self.postMessage({type:'ready'});
self.onmessage=event=>{
 const {text,rules,context,story}=event.data;let output=text;const errors:string[]=[];
 for(const rule of rules){
  self.postMessage({type:'progress',text:output,errors,ruleName:rule.scriptName});
  const result=applyRegexRules(output,[rule],context);output=result.text;errors.push(...result.errors);
 }
 const styles=story?storyStyles(output,rules,context,story.streaming,errors,ruleName=>self.postMessage({type:'progress',text:output,errors,ruleName})):undefined;
 self.postMessage({text:output,errors,styles});
};
