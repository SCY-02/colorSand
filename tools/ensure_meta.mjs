import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) { add(path, 'directory'); walk(path); }
        else if (['.ts', '.png', '.wav'].includes(extname(path))) add(path, { '.ts': 'typescript', '.png': 'image', '.wav': 'audio-clip' }[extname(path)]);
    }
}

function add(path, importer) {
    if (existsSync(path + '.meta')) return;
    const uuid = randomUUID();
    const ver = { directory: '1.2.0', typescript: '4.0.24', image: '1.0.27', 'audio-clip': '1.0.0' }[importer];
    const meta = { ver, importer, imported: true, uuid, files: [], subMetas: {}, userData: {} };
    if (importer === 'directory' && basename(path) === 'resources') {
        meta.userData = { isBundle: true, bundleConfigID: 'default', bundleName: 'resources', priority: 8 };
    }
    if (importer === 'audio-clip') {
        meta.files = ['.json', '.wav'];
        meta.userData = { downloadMode: 0 };
    }
    if (importer === 'image') {
        const id = '6c48a';
        const textureId = uuid + '@' + id;
        meta.files = ['.json', '.png'];
        meta.userData = { type: 'texture', fixAlphaTransparencyArtifacts: true, hasAlpha: true, redirect: textureId };
        meta.subMetas[id] = {
            importer: 'texture', uuid: textureId, displayName: basename(path, '.png'), id, name: 'texture',
            userData: { wrapModeS: 'clamp-to-edge', wrapModeT: 'clamp-to-edge', imageUuidOrDatabaseUri: uuid,
                isUuid: true, visible: false, minfilter: 'linear', magfilter: 'linear', mipfilter: 'none', anisotropy: 0 },
            ver: '1.0.22', imported: true, files: ['.json'], subMetas: {},
        };
    }
    writeFileSync(path + '.meta', JSON.stringify(meta, null, 2) + '\n');
}

walk('assets');
