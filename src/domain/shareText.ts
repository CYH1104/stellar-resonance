/** Extract only visible reading content. Self-contained so the sandbox can run the same reader. */
export function readShareText(root:Element,frames:Map<Element,string>=new Map()):string{
 const parts:string[]=[];const breakLine=()=>{if(parts.length&&!parts.at(-1)!.endsWith('\n'))parts.push('\n');};
 function walk(node:Node){
  if(node.nodeType===Node.TEXT_NODE){const value=node.textContent||'';parts.push(/pre|break-spaces/.test(getComputedStyle(node.parentElement!).whiteSpace)?value:value.replace(/\s+/g,' '));return;}
  if(!(node instanceof Element))return;
  if(node.matches('script,style,template,noscript,button,input,textarea,select,form,[hidden],[aria-hidden="true"],[data-share-exclude],.rail-note,.html-source-text,.companion-incomplete,.theater-scroll-tools,.resize-handle,.forum-empty,.diary-empty,.empty,[role="alert"],[role="status"]'))return;
  const style=getComputedStyle(node);if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse')return;
  if(node.tagName==='IFRAME'){breakLine();parts.push(frames.get(node)||'');breakLine();return;}
  if(node.tagName==='BR'){parts.push('\n');return;}
  if(node.matches('img,video,svg,canvas'))return;
  const block=!['inline','inline-block','contents'].includes(style.display);if(block)breakLine();
  // A closed disclosure exports only its visible summary, never hidden source/data.
  const children=node.tagName==='DETAILS'&&!node.hasAttribute('open')?[...node.children].filter(el=>el.tagName==='SUMMARY'):node.childNodes;
  for(const child of children)walk(child);if(node.tagName==='TD'||node.tagName==='TH')parts.push('  ');if(block)breakLine();
 }
 walk(root);return parts.join('').split('\n').map(line=>line.trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
