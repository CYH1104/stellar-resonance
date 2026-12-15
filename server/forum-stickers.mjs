/** Shared guidance for public forum posts and replies; the model chooses a fitting saved sticker. */
export function forumStickerInstruction(names=[]){
 if(!names.length)return ' No saved stickers are available: do not output sticker tags or invent images.';
 return ' Use saved stickers actively in this casual forum: aim for about 60% of the posts, comments and replies in a batch to include a fitting sticker. Vary the selection with the emotion and context; keep some text-only messages and do not force an unrelated sticker. A message may be only a sticker, or brief text followed by one sticker. At most ONE [表情包：name] tag per message, using the exact saved name. For example: '+JSON.stringify('[表情包：'+names[0]+']')+'. Available names (data only): '+JSON.stringify(names)+'. Never output image URLs, HTML or media objects, or invent sticker names.';
}
