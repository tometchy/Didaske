// Conservative, offline segmentation of the selected TR occurrence.
// The family index concerns lexical relationships, not the current inflection.
// Rules below require both a compatible grammar code and an exact surface match.
// Accents/breathings are not part of the unaccented morpheme notation; retain
// diaeresis and iota subscript so they cannot create false surface matches.
function plain(value) {
  return String(value ?? "").toLowerCase().normalize("NFD")
    .replace(/[\u0300\u0301\u0342\u0313\u0314\u0304\u0306]/gu,"")
    .normalize("NFC").replaceAll("ς","σ");
}
const finalSigma = value => value.replace(/σ$/u,"ς");
const left = value => value ? value+"-" : "∅";
const right = value => value ? "-"+finalSigma(value) : "∅";

// Only independently identifiable root variants and extensions are recorded.
// A similar spelling or a Strong derivation is not evidence for a suffix.
const nominalRoots = new Map([
  [3056,["λογοσ","λογ"]], [2316,["θεοσ","θε"]],
  [2889,["κοσμοσ","κοσμ"]], [746,["αρχη","αρχ"]],
  [26,["αγαπη","αγαπ"]], [2041,["εργον","εργ"]],
  [4690,["σπερμα","σπερ"]], [2917,["κριμα","κρι"]],
  [2307,["θελημα","θελ"]],
]);
const verbRoots = new Map([
  [3089,["λυω","λυ"]], [1125,["γραφω","γραφ"]],
  [3004,["λεγω","λεγ"]], [3306,["μενω","μεν"]],
  [991,["βλεπω","βλεπ"]], [191,["ακουω","ακου"]],
  [3992,["πεμπω","πεμπ"]], [906,["βαλλω",null]],
  [2983,["λαμβανω",null]], // present-stem alteration; do not infer a suffix
]);

// Each entry gives the observed ending group, followed by the case ending
// alone where the stem vowel and ending remain separable. null = coalesced or
// altered (not a guessed ending); "" = a genuine zero ending.
const second = {
  NS:["οσ","σ"], GS:["ου",null], DS:["ῳ",null], AS:["ον","ν"], VS:["ε",""],
  NP:["οι",null], GP:["ων",null], DP:["οισ",null], AP:["ουσ",null], VP:["οι",null]
};
const secondNeuter = {...second, NS:["ον","ν"], VS:["ον","ν"],
  NP:["α",null], AP:["α",null], VP:["α",null]};
function first(vowel) {
  // Feminine first-declension stems in alpha or eta. The alpha/eta
  // genitive/dative alternation is accepted only when the actual form agrees.
  return {
    NS:[vowel,""], GS:[vowel+"σ","σ"], DS:[vowel==="α"?"ᾳ":"ῃ",null],
    AS:[vowel+"ν","ν"], VS:[vowel,""], NP:["αι",null], GP:["ων",null],
    DP:["αισ",null], AP:["ασ",null], VP:["αι",null]
  };
}
const thirdMa = {
  NS:["μα",""], AS:["μα",""], VS:["μα",""],
  GS:["ματοσ","οσ"], DS:["ματι","ι"],
  NP:["ματα","α"], AP:["ματα","α"], VP:["ματα","α"],
  GP:["ματων","ων"], DP:["μασι",null]
};
const activePresent = {
  "I-1S":["ω"], "I-2S":["εισ"], "I-3S":["ει"],
  "I-1P":["ομεν"], "I-2P":["ετε"], "I-3P":["ουσι","ουσιν"],
  N:["ειν"], "M-2S":["ε"], "M-3S":["ετω"], "M-2P":["ετε"]
};

const middlePresent = {
  "I-1S":["ομαι"], "I-2S":["ῃ","ει"], "I-3S":["εται"],
  "I-1P":["ομεθα"], "I-2P":["εσθε"], "I-3P":["ονται"],
  N:["εσθαι"], "M-2S":["ου"], "M-2P":["εσθε"]
};
const activeFirstAorist = {
  "I-1S":["α"], "I-2S":["ασ"], "I-3S":["ε","εν"],
  "I-1P":["αμεν"], "I-2P":["ατε"], "I-3P":["αν"],
  N:["αι"], "M-2S":["ον"], "M-2P":["ατε"]
};

function nominal(word, lemma, form) {
  const match=/^N-([NGDAV][SP])([MFN])$/.exec(word.grammar ?? "");
  if (!match) return null;
  const [,slot,gender]=match;
  let base,stem,entry,declension,changed=false;
  if (gender==="N" && lemma.endsWith("μα")) {
    base=lemma.slice(0,-2); stem=base+"ματ"; entry=thirdMa[slot]; declension=3;
    if (slot==="DP" && form===base+"μασιν") entry=["μασιν",null];
    changed=["NS","AS","VS","DP"].includes(slot);
  } else if ((gender==="N" && lemma.endsWith("ον")) || (gender!=="N" && lemma.endsWith("οσ"))) {
    base=lemma.slice(0,-2); stem=base+"ο"; entry=(gender==="N"?secondNeuter:second)[slot]; declension=2;
    changed=slot==="VS" && gender!=="N";
  } else if (gender==="F" && /^[\p{Script=Greek}]+[αη]$/u.test(lemma) &&
    lemma.length>2 && lemma!=="γυνη" && Number(word.strong)!==1135) { // γυνή is not first declension
    base=lemma.slice(0,-1);
    // Short-alpha stems alternate with eta after other consonants. Accept the
    // case-specific form without inventing alpha or eta in the displayed stem.
    const vowel=lemma.slice(-1);
    stem=lemma; entry=first(vowel)[slot]; declension=1;
    if (vowel==="α" && !/[ειρ]$/u.test(base) && ["GS","DS"].includes(slot)) {
      entry=first("η")[slot]; changed=true;
    }
  } else return null;
  if (!base || !entry || base+entry[0]!==form) return null;
  const rootEntry=nominalRoots.get(Number(word.strong));
  const root=rootEntry?.[0]===lemma && stem.startsWith(rootEntry[1]) ? rootEntry[1] : null;
  const suffix=root===null ? null : stem.slice(root.length);
  return {
    stem:left(stem), root:root===null?null:left(root),
    extension:suffix===null?null:right(suffix),
    ending:entry[1]===null?null:right(entry[1]),
    // With no established root, the surface ending group is not necessarily
    // the whole suffix + case ending. Keep it separate from termination.
    termination:root===null?null:right(form.slice(root.length)),
    surfaceEnding:root===null?right(entry[0]):null,
    declension, changed:changed || entry[1]===null
  };
}

function verbal(word, lemma, form) {
  // Match a limited, regular paradigm to the actual inflection. For verbs,
  // stem means the tense-specific verb stem before the inflectional ending
  // group (which may include a thematic vowel).
  const code=/^V-([PFA])([AMDNEP])([INM](?:-[123][SP])?)$/.exec(word.grammar ?? "");
  if (code) {
    const [,tense,voice,slot]=code;
    const omega=lemma.endsWith("ω") && !/[αεο]ω$/u.test(lemma);
    const deponent=lemma.endsWith("ομαι");
    const base=omega?lemma.slice(0,-1):deponent?lemma.slice(0,-4):"";
    if (base && (voice!=="A" || omega)) {
      let table=null, stem=base, augment="";
      if (tense==="P") table=voice==="A"?activePresent:middlePresent;
      if (tense==="F" && voice==="A") {
        stem=base+"σ"; table=activePresent;
      }
      if (tense==="A" && voice==="A") {
        stem=base+"σ"; table=activeFirstAorist;
        // Only a transparent syllabic augment of a consonant-initial stem.
        // Vowel lengthening, internal augment and sound changes need separate
        // attested profiles; exact matching rejects those here.
        if (slot.startsWith("I")) {
          if (!/^[βγδζθκλμνξπστφχψ]/u.test(base)) return null;
          augment="ε";
        }
      }
      const ending=table?.[slot]?.find(value=>augment+stem+value===form);
      if (ending) {
        const profile=verbRoots.get(Number(word.strong));
        const root=profile?.[0]===lemma && profile[1] && stem.startsWith(profile[1])?profile[1]:null;
        return {augment:augment?left(augment):null,stem:left(stem),root:root===null?null:left(root),
          extension:root===null?null:right(stem.slice(root.length)),
          ending:right(ending),termination:root===null?null:right((stem+ending).slice(root.length))};
      }
    }
  }
  // Verified second-aorist stem of the compound in John 1:5. The preverb's
  // surface form and augment are distinct from the root (κατ-ε-λαβ-ε[ν]).
  if (Number(word.strong)===2638 && lemma==="καταλαμβανω" &&
      /^V-(?:2)?AAI-3S$/.test(word.grammar ?? "") &&
      ["κατελαβε","κατελαβεν"].includes(form)) {
    const ending=form.slice("κατελαβ".length);
    return {prefix:left("κατ"),augment:left("ε"),root:left("λαβ"),extension:"∅",
      stem:left("καταλαβ"),ending:right(ending),termination:right(ending)};
  }
  return null;
}

export function inflectionParts(word) {
  if (!word?.strong || !word.lemma || !word.greek) return null;
  const lemma=plain(word.lemma), form=plain(String(word.greek).trim().replace(/[.,;:!?··;]+$/u,""));
  if (!/^[\p{Script=Greek}\p{M}]+$/u.test(lemma) ||
      !/^[\p{Script=Greek}\p{M}]+$/u.test(form)) return null;
  return nominal(word,lemma,form) ?? verbal(word,lemma,form);
}
