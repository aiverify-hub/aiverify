// Fred's Dec 19 finding: taking verse names out of a faith answer must never cut the answer short.
const test=require('node:test');const assert=require('node:assert');
const src=require('fs').readFileSync(require('path').join(__dirname,'..','index.js'),'utf8');
eval(src.match(/function v5132DropVerseRefs[^\r\n]*/)[0]);
eval(src.match(/function v5132NoVersesInAnswer[\s\S]*?\r?\n}\r?\n/)[0]);
test('a verse name the sentence needs is left in place',()=>assert.strictEqual(v5132NoVersesInAnswer('The main point of John 3:16 is that God loves the world.'),'The main point of John 3:16 is that God loves the world.'));
test('later sentences are kept',()=>assert.strictEqual(v5132NoVersesInAnswer('You can forgive someone. Matthew 6:14 speaks of forgiveness. You can still keep boundaries.'),'You can forgive someone. Scriptures speak of forgiveness. You can still keep boundaries.'));
test('a bracketed reference goes',()=>assert.strictEqual(v5132NoVersesInAnswer('Yes, Scriptures say to let no corrupting talk come out of your mouth (Ephesians 4:29).'),'Yes, Scriptures say to let no corrupting talk come out of your mouth.'));
test('a quoted verse before its reference goes',()=>assert.strictEqual(v5132NoVersesInAnswer('Yes, Scriptures say gossip is wrong: “A talebearer revealeth secrets.” (Proverbs 11:13).'),'Yes, Scriptures say gossip is wrong.'));
test('two named verses keep their meaning',()=>assert.strictEqual(v5132NoVersesInAnswer('Yes, Scriptures say gossip is wrong: Proverbs 11:13 says a gossip betrays a confidence, and Proverbs 16:28 says a gossip separates close friends.'),'Yes, Scriptures say gossip is wrong: one passage says a gossip betrays a confidence, and another passage says a gossip separates close friends.'));
