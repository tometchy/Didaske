import test from "node:test";
import assert from "node:assert/strict";
import { packWordStudy, wordBody, wordLabels } from "../../app/src/word-study.js";
import { verifyWordStudy } from "../../app/scripts/verify-word-study.js";
import { wordParts } from "../../app/src/views/word-families.js";
import { catalog } from "../../app/src/i18n/index.js";
for (const locale of ["pl","en"]) test("Packed word fields and links round trip in "+locale,()=>{
  const labels=wordLabels(locale);
  const words=[1,2,3].map(ordinal=>{
    const englishDictionary=ordinal===2;
    const lines=[[labels[0],"N-DSF · grammar"],[labels[1],"ἀρχή","grc"],[labels[2],ordinal===3?null:"G746"],
      [labels[3],"początek & źródło","pl"],[labels[4],"origin"],[labels[englishDictionary?6:5],"beginning","en"],
      [labels[7],""],[labels[8],"long <definition>","en"]];
    const data={reference:"TR · J 1,1",context:"ἐν <b>ἀρχῇ</b>",lines,englishDictionary,
      parts:ordinal===1 ? '<span>Root</span> <a href="/'+locale+'/Dictionary/family/leg/">λεγ-</a>'
        +wordParts([],locale,catalog[locale].families,{strong:4690,lemma:"σπέρμα",greek:"σπέρματος",grammar:"N-GSN"})
        : '<small>—</small>',
      dictionary:'<a href="/'+locale+'/Dictionary/x/" data-detail>Dictionary</a>',
      back:'<a href="/'+locale+'/Biblia/TR/J/1/#v1">Return</a>'};
    return {route:{kind:"word",locale,book:"J",chapter:1,verse:1,ordinal},
      model:{title:"ἀρχῇ",wordStudy:data,body:wordBody(data)}};
  });
  const html=packWordStudy(words,locale);
  verifyWordStudy(html,words);
  assert.throws(()=>verifyWordStudy(html.replace("/family/leg/","/family/lab/"),words),/mismatch/);
  assert.throws(()=>verifyWordStudy(html.replace("G746","G999"),words),/mismatch/);
  assert.throws(()=>verifyWordStudy(html.replace("-ματος","-μα"),words),/mismatch/);
  assert.throws(()=>verifyWordStudy(html.replace("początek","wrong"),words),/mismatch/);
});
