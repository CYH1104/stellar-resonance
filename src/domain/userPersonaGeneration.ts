// User and NPC cards share the same form, extended biography sections and fill-only merge.
export {
  npcFormFields as userPersonaFields,
  npcOtherSections as userPersonaSections,
  mergeNpcPersonaDraft as mergeUserPersonaDraft,
  missingNpcFields as missingUserPersonaFields,
} from './npcGeneration.ts';

import type {Preferences} from './contracts';
import {npcGenerationContext} from './npcGeneration.ts';
export interface UserPersonaReferences {worldbooks:boolean;preset:boolean}
export interface UserPersonaGenerationContext extends UserPersonaReferences {
  kind:'user';worldbookEntries:{book:string;title:string;content:string}[];presetEntries:{name:string;content:string}[];
}
export const defaultUserPersonaReferences=():UserPersonaReferences=>({worldbooks:true,preset:false});
export function userPersonaGenerationContext(references:UserPersonaReferences,preferences:Preferences,worldbookIds:string[],presetId:string):UserPersonaGenerationContext {
  const context=npcGenerationContext({userPersonaId:'',...references},[],preferences,worldbookIds,presetId);
  return {kind:'user',worldbooks:context.worldbooks,preset:context.preset,worldbookEntries:context.worldbookEntries,presetEntries:context.presetEntries};
}
