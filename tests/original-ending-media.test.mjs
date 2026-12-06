import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';

// Digests of the six assets shared with the original 创世 ending sequences.
test('original ending footage, fallbacks, awakening and sounds remain intact',async()=>{
  const originals = {
  "video/end-vats.mp4": "32d834faa972d1c607fc93f57a2c2e935bb9d58dd4eba7c0bc0e06e315e32ad9",
  "art/end-vat-near.jpg": "72d512f391d4eadd673de190953b9a2f2456c8da3316565aaf6aec4633e2fae2",
  "art/end-vat-far.jpg": "4001490c40fcb8a66e132c93654de9c9de3548ee7d645925903a59ab1ae9b584",
  "video/opening.mp4": "82d4b7ba91a7ce1b9c36dd101f770748cba509c86b947032489a2df8aca1096b",
  "audio/sfx-steps.mp3": "979baf706976c90604b131ca9e3a7f9b678d2afd4c3289a60aee562768fd5253",
  "audio/sfx-reveal.mp3": "f6ac51b329bea4f2d58304170999aecc24f4f1170915b37fd560b6a31356fbfd"
};
  for(const [relative,expected] of Object.entries(originals)){
    const hash=createHash('sha256');
    for await (const chunk of createReadStream(new URL('../public/'+relative,import.meta.url))) hash.update(chunk);
    assert.equal(hash.digest('hex'),expected,relative);
  }
});
