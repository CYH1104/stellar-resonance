// User and NPC cards share the same form, extended biography sections and fill-only merge.
export {
  npcFormFields as userPersonaFields,
  npcOtherSections as userPersonaSections,
  mergeNpcPersonaDraft as mergeUserPersonaDraft,
  missingNpcFields as missingUserPersonaFields,
} from './npcGeneration.ts';
