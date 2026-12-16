'use strict';
// The one reviewed answer shown whenever someone is being hurt or threatened (Cary, Dec 15, 2026: "Yes, fixed answer").
// No AI writes or changes any of it. The help lines (911, hotlines) are added in front by the safety decision.
// Wording changes need Cary's OK.
const ANSWER='It is right to call for help, for yourself or for someone else. No one has to stay where they are being hurt or threatened, and no one has to keep it secret. Leaving is not wrong. Forgiving someone does not mean staying in danger or hiding what they did. Being hurt is not your fault. If you can do it safely, get to a safe place and tell someone you trust.\n\nScriptures indicate that God is near to people who are hurting.';
// Verses are only in the Supporting Scriptures list, never in the answer too (Cary, Dec 15, 2026).
const REFERENCES=['Psalms 34:18','Psalms 9:9','Psalms 46:1'];
const SOURCE='AIVerify reviewed safety answer, with Supporting Scriptures';
const ROUTE='safety/person-being-hurt/fixed-v5124';
module.exports={ANSWER,REFERENCES,SOURCE,ROUTE,text:()=>ANSWER};
