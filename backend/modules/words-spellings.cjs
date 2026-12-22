'use strict';
// Reviewed spelling equivalents, not synonyms or fuzzy corrections. Targets are
// checked against the bundled text before an alias is used.
const SAME_WORD=Object.freeze({savior:'saviour',honor:'honour',neighbor:'neighbour',show:'shew',showed:'shewed',color:'colour',labor:'labour',favor:'favour',counselor:'counsellor',fulfill:'fulfil',music:'musick',plow:'plough'});
// Name forms remain independent searches and independent totals.
const NAME_FORMS=Object.freeze([['elijah','elias'],['isaiah','esaias'],['noah','noe'],['jonah','jonas'],['hosea','osee'],['elisha','eliseus'],['jeremiah','jeremias','jeremy']].map(Object.freeze));
// Reviewed inflections. Each target must occur verbatim in the local corpus.
const ENDINGS=Object.freeze([['s','s'],['ed','ed'],['ing','ing'],['er','er'],['ers','ers'],['able','able'],['s','s']]);
function spelling(word,exists){
 if(SAME_WORD[word]&&exists(SAME_WORD[word]))return SAME_WORD[word];
 for(const [from,to]of Object.entries(SAME_WORD))for(const [a,b]of ENDINGS){if(from==='show'&&['er','ers','able'].includes(a))continue;const left=from+a,right=to+b;if(word===left&&exists(right))return right;}
 return word;
}
module.exports={SAME_WORD,NAME_FORMS,spelling};
