import test from "node:test";
import assert from "node:assert/strict";
import {inflectionParts} from "../../app/src/greek-inflection.js";
import {wordParts} from "../../app/src/views/word-families.js";
import {wordBody,packWordStudy,wordLabels} from "../../app/src/word-study.js";
import {catalog} from "../../app/src/i18n/index.js";
const token=(strong,lemma,greek,grammar)=>({strong,lemma,greek,grammar});
const seed=token(4690,"σπέρμα","σπέρματος","N-GSN");

test("consonant stem distinguishes root, extension, stem, case ending and termination",()=>{
  assert.deepEqual(inflectionParts(seed),{
    stem:"σπερματ-",root:"σπερ-",extension:"-ματ",ending:"-ος",
    termination:"-ματος",surfaceEnding:null,declension:3,changed:false
  });
  const singular=inflectionParts(token(4690,"σπέρμα","σπέρμα","N-NSN"));
  assert.equal(singular.ending,"∅");
  assert.equal(singular.termination,"-μα");
  assert.equal(singular.changed,true);
  const plural=inflectionParts(token(4690,"σπέρμα","σπέρμασιν","N-DPN"));
  assert.equal(plural.ending,null);
  assert.equal(plural.termination,"-μασιν");
});

test("recognizes first/second declensions, coalescence and unaccented morphemes",()=>{
  const logos=inflectionParts(token(3056,"λόγος","ΛΌΓΟΣ,".normalize("NFD"),"N-NSM"));
  assert.equal(logos.root,"λογ-");
  assert.equal(logos.extension,"-ο");
  assert.equal(logos.stem,"λογο-");
  assert.equal(logos.ending,"-ς");
  assert.equal(logos.termination,"-ος");
  const gen=inflectionParts(token(3056,"λόγος","λόγου","N-GSM"));
  assert.equal(gen.ending,null);
  assert.equal(gen.termination,"-ου");
  assert.equal(gen.changed,true);
  const arche=inflectionParts(token(746,"ἀρχή","ἀρχῇ","N-DSF"));
  assert.equal(arche.declension,1);
  assert.equal(arche.stem,"αρχη-");
  assert.equal(arche.termination,"-ῃ");
  assert.equal(arche.ending,null);
});

test("generic regular inflection is partial, not an invented root or suffix",()=>{
  const doulos=inflectionParts(token(1401,"δοῦλος","δούλους","N-APM"));
  assert.equal(doulos.root,null);
  assert.equal(doulos.extension,null);
  assert.equal(doulos.stem,"δουλο-");
  assert.equal(doulos.ending,null);
  assert.equal(doulos.surfaceEnding,"-ους");
  assert.equal(doulos.termination,null);
});

test("distinguishes verb stem, augment, prefix and ending",()=>{
  const compound=inflectionParts(token(2638,"καταλαμβάνω","κατέλαβεν.","V-2AAI-3S"));
  assert.equal(compound.prefix,"κατ-");
  assert.equal(compound.augment,"ε-");
  assert.equal(compound.root,"λαβ-");
  assert.equal(compound.stem,"καταλαβ-");
  assert.equal(compound.ending,"-εν");
  const present=inflectionParts(token(3089,"λύω","λύομεν","V-PAI-1P"));
  assert.equal(present.stem,"λυ-");
  assert.equal(present.ending,"-ομεν");
  assert.equal(present.extension,"∅");
  const middle=inflectionParts(token(3089,"λύω","λύεται","V-PEI-3S"));
  assert.equal(middle.ending,"-εται");
  const aorist=inflectionParts(token(3089,"λύω","ἔλυσεν","V-AAI-3S"));
  assert.equal(aorist.augment,"ε-");
  assert.equal(aorist.stem,"λυσ-");
  assert.equal(aorist.extension,"-ς");
  assert.equal(aorist.termination,"-σεν");
});

test("rejects mismatched morphology, ambiguous and unsupported forms",()=>{
  for (const word of [
    {...seed,grammar:"N-DSN"}, {...seed,greek:"σπέρμα τος"}, {...seed,strong:null},
    token(1135,"γυνή","γυνή","N-NSF"),
    token(1510,"εἰμί","ἐστίν","V-PAI-3S"),
    token(3004,"λέγω","εἶπεν","V-2AAI-3S"),
    token(3056,"λόγος","λόγου","N-GSM / N-DSF"),
    token(3056,"λόγος","λογῳ","N-NSM")
  ]) assert.equal(inflectionParts(word),null,JSON.stringify(word));
  assert.equal(inflectionParts(null),null);
});

for (const locale of ["pl","en"]) test("generated parts are localized and survive packed word markup: "+locale,()=>{
  const t=catalog[locale], parts=wordParts([],locale,t.families,seed);
  assert.match(parts,/class="word-inflection" open/);
  for (const key of ["root","extension","stem","ending","termination","declension"])
    assert.ok(parts.includes(t.families.inflection[key]),key);
  assert.match(parts,/-ματος/);
  assert.match(parts,/lang=grc/);
  const labels=wordLabels(locale);
  const data={reference:"TR",context:"σπέρματος",parts,
    lines:[[labels[0],"N-GSN"],[labels[1],"σπέρμα","grc"],[labels[2],"G4690"],
      [labels[3],""],[labels[4],""],[labels[5],""],[labels[7],""],[labels[8],""]],
    back:"",dictionary:"",englishDictionary:false};
  const route={kind:"word",locale,book:"J",chapter:1,verse:1,ordinal:1};
  const body=wordBody(data), packed=packWordStudy([{route,model:{title:"σπέρματος",wordStudy:data,body}}],locale);
  assert.ok(body.includes(parts));
  assert.ok(packed.includes(parts));
  assert.match(wordParts([],locale,t.families,token(1510,"εἰμί","ἐστίν","V-PAI-3S")),/no-parts/);
});
