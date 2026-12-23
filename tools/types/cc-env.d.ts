/// <reference path="../../node_modules/@cocos/creator-types/engine/cc.editor.d.ts" />

// Creator supplies the cc/env virtual module when compiling a project.
declare module 'cc/env' {
    export { DEBUG, PREVIEW } from 'cc/editor/populate-internal-constants';
}
