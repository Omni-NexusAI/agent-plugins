import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = name => readFile(new URL('../webui/' + name, import.meta.url), 'utf8');

// The eye's methods, lifted from the store's source so they are tested without the host's modules.
async function eye(state) {
    const source = await read('setup-store.js');
    const start = source.indexOf('    setKey(role, value)'), end = source.indexOf('    },', source.indexOf('    toggleKey(role)')) + 6;
    const methods = new Function('return {' + source.slice(start, end) + '}')();
    return Object.assign(methods, { keys: {}, savedKeys: {}, shown: {} }, state);
}

test('The eye only shows and hides what was typed here; nothing is asked of the server', async () => {
    const store = await eye({});
    store.setKey('conversation', 'typed-test-key');
    assert.equal(store.toggleKey('conversation'), true);
    assert.deepEqual([store.keyShown('conversation'), store.keyValue('conversation')], [true, 'typed-test-key']);
    assert.equal(store.toggleKey('conversation'), false);                                          // second click hides it
    assert.equal(store.keyShown('conversation'), false);
});

test('A saved key is write-only: the eye has nothing of its own to show', async () => {
    const store = await eye({ savedKeys: { tts: true } });
    assert.equal(store.keyValue('tts'), '');
    assert.equal(store.toggleKey('tts'), true);                                                    // shows the (empty) field
    assert.equal(store.keyValue('tts'), '');                                                      // the saved key never returns
    store.setKey('tts', 'n');                                                                     // typing hides again
    assert.deepEqual([store.keyShown('tts'), store.keyValue('tts')], [false, 'n']);
});

test('setKey is tri-state: a typed value drafts, an explicit empty value is a clear intent, anything else clears the field', async () => {
    const store = await eye({});
    store.setKey('conversation', '');                                                            // no key to clear yet
    assert.deepEqual(store.keys, {});
    store.setKey('conversation', 'draft-key');
    assert.deepEqual(store.keys, { conversation: 'draft-key' });
    store.setKey('conversation', '');                                                            // now there is one to clear
    assert.deepEqual(store.keys, { conversation: '' });
    store.setKey('conversation', undefined);
    assert.deepEqual(store.keys, {});
    const saved = await eye({ savedKeys: { tts: true } });
    saved.setKey('tts', '');                                                                     // clear a saved key without typing
    assert.deepEqual(saved.keys, { tts: '' });
});

test('Every card with its own key field has the eye, and loading or resetting the settings hides what was shown', async () => {
    for (const [file, name] of [['conversation-model-field.html', 'convo-key-eye'], ['classifier-model-field.html', 'classifier-key-eye'], ['speech-output-field.html', 'speech-key-eye']]) {
        const card = await read(file);
        assert.ok(card.includes(`data-convo-field="${name}"`) && card.includes('@click="$store.convoSetup.toggleKey(role)"'), file);
        assert.ok(card.includes(`'masked-text-input': !$store.convoSetup.keyShown(role)`), file);
        assert.doesNotMatch(card, /type="password"/, file);
    }
    const source = await read('setup-store.js');
    assert.equal(source.split('this.keys = {}; this.shown = {}').length - 1, 3);
    assert.equal(source.split('this.keys = {}').length - 1, 3);
});
