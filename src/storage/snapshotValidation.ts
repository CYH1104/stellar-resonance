import type {Snapshot} from '../domain/contracts';
import {backup,parseBackup} from '../domain/story';
import {snapshotRows} from './recordSnapshot';
import {createCloudSave} from '../domain/cloudBackup';
export function prepareSnapshotSync(value:Snapshot){const safe=parseBackup(backup(value));return {safe,rows:snapshotRows(safe)};}
export function serializeSnapshotSync(value:Snapshot,cloud=false){if(cloud)return createCloudSave(value,{...value.preferences,characterImages:{...value.preferences.characterImages,...value.archive?.characterImages}},value.archive?.nicknameImages);const text=backup(value);parseBackup(text);return text;}
