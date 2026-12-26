#!/usr/bin/env python3
"""Reproduce the Polish Ignatius TEI from the pinned 1924 OCR and editorial anchors."""
import argparse
import re
from pathlib import Path
from xml.etree import ElementTree as ET
SOURCE_DIR = Path(__file__).resolve().parents[2] / 'input-raw/ignatius'

# OCR index, inclusive start, exclusive stop; scan page = OCR index + 15.
starts=[1,2,1,2,1,2,1,2,1,2,1,2,1,2,1,1,1,2,1,2,1,2,1,2,1,2,1,2,1,2,1,1,1,2,1,2,1,1,1,2,1,2]
ends=[22,35,33,33,31,36,33,30,35,12,27,35,35,35,31,23,34,35,33,23,18,33,35,35,31,29,27,35,34,36,28,25,33,35,34,33,7,26,34,35,35,25]
works=[('Ef',201,210),('Mag',211,215),('Tral',216,220),('Rz',221,226),('Filad',227,231),('Smyr',232,237),('Pol',238,242)]
# Marginal numbers are sometimes attached to the preceding line, not the actual paragraph start.
# Retain line/cross-page hyphen joins, exclude running headers, page numbers and editorial footnotes.
def transcribe(source_dir):
    ps=(source_dir/'lisiecki-1924-ocr.txt').read_text().split('\f')
    if len(ps) != 43 or ps[-1].strip():
        raise ValueError('Expected exactly 42 OCR pages')
    raw={}
    for i in range(201,243):
        lines=ps[i-201].splitlines()[starts[i-201]:ends[i-201]]
        raw[i]='\n'.join(lines)
    # Isolated marginal/OCR glyphs misread as actual characters, checked against page images/second OCR.
    raw[203]=raw[203].replace('u modlitwa','modlitwa')
    raw[206]=raw[206].replace('0\tktóry','O który').replace('1\tniema','I niema')
    raw[207]=raw[207].replace('1\tak samo','Tak samo')
    raw[230]=raw[230].replace('1 wiara','I wiara')
    raw[234]=raw[234].replace('0\tczłowieka','o człowieka').replace('1\tmodlitwy','i modlitwy')

    texts={w:tidy('\n'.join(raw[i] for i in range(a,b+1))) for w,a,b in works}
    for w,t in texts.items():
        for old,new in corrections.get(w,{}).items():
            t=t.replace(old,new)
        texts[w]=t.replace('"','”').replace('“','”')
    return texts

def tidy(x):
    x=re.sub(r'(?m)^\s*(?:\d+[\'’!]?|I1|li1|S1|6l|8l|V|■|-)\s+(?=\S)', '',x)
    # No Arabic numbers occur in the letter bodies except the date (24 August).
    x=re.sub(r'(?<=[^\W\d_]|[.,;!?"”’“:])\d(?=[\s.,;!?"”’“:]|$)', '',x)
    x=re.sub(r'(?m)^[ \t]+','',x)
    x=re.sub(r'(?<=[\w])[-¬]\s*\n\s*(?=\w)', '',x)
    x=x.replace('¬','').replace('\t',' ')
    return ' '.join(x.split())

corrections={
 'Ef': {'przeblogosławionemu':'przebłogosławionemu','JezusaChrystusa,Boga naszego,Kościołowi':'Jezusa Chrystusa, Boga naszego, Kościołowi','w riezie':'w Efezie','uczniem....^':'uczniem....','skrzepi! mnie':'skrzepił mnie','bo jaźń':'bojaźń','gromadzie Na':'gromadzić Na','w;ary':'wiary','Chrystusie. ^':'Chrystusie.','Chrystusem? .':'Chrystusem?','wiecznym.’':'wiecznym.','wieku\' nic':'wieku nic','aie żyć':'ale żyć','W Chrystusie Jezusie. ^':'W Chrystusie Jezusie.','Ducha świętego.':'Ducha Świętego.'},
 'Mag': {'życiem .Jezusa':'życiem Jezusa','.Sprawiedliwy':'„Sprawiedliwy','oskarżycielem.,':'oskarżycielem.”','ciała,.':'ciała,'},
 'Tral': {')eg°>':'jego,','To znaczy: ,':'To znaczy:','ołtarza; jest czysty':'ołtarza, jest czysty','trzyma zdała':'trzyma zdala'},
 'Rz': {'Tych zas':'Tych zaś'},
 'Filad': {'wystawione Prawda':'wystawione. Prawda'},
 'Smyr': {'pr(awdy':'prawdy','ciała.“2':'ciała.”','\\frięc':'więc','istotnie się stało doskonale':'istotnie się stało doskonałe'},
 'Pol': {'Syrjł':'Syrji','Jak włodarze':'Jak włódarze'},
}

PUBLIC_DOMAIN = 'https://creativecommons.org/publicdomain/mark/1.0/'
EDITION_URN = 'urn:didaske:ignatius:lisiecki-1924-pl'
NS = 'http://www.tei-c.org/ns/1.0'
XML_LANG = '{http://www.w3.org/XML/1998/namespace}lang'


def convert(source_dir=SOURCE_DIR):
    """Produce the pinned transcription; anchors preserve print paragraph boundaries."""
    texts = transcribe(source_dir)
    anchors = {}
    for line in (source_dir/'lisiecki-1924-anchors.txt').read_text().splitlines():
        if line.startswith('['):
            work = line[1:-1]
            anchors[work] = []
        else:
            anchors[work].append(line.split('|'))
    if list(anchors) != [work for work, _, _ in works]:
        raise ValueError('Unexpected letter inventory')
    root = ET.Element('TEI', {'xmlns': NS})
    header = ET.SubElement(root, 'teiHeader')
    desc = ET.SubElement(header, 'fileDesc')
    title = ET.SubElement(desc, 'titleStmt')
    ET.SubElement(title, 'title').text = 'Listy św. Ignacego Antjocheńskiego'
    ET.SubElement(title, 'author').text = 'Ignatius of Antioch'
    resp = ET.SubElement(title, 'respStmt')
    ET.SubElement(resp, 'resp').text = 'Polish translator'
    ET.SubElement(resp, 'name').text = 'Arkadiusz Lisiecki (1880–1930)'
    pub = ET.SubElement(desc, 'publicationStmt')
    ET.SubElement(pub, 'publisher').text = 'Didaske'
    avail = ET.SubElement(pub, 'availability', {'status':'free'})
    ET.SubElement(avail, 'licence', {'target':PUBLIC_DOMAIN}).text = 'Public domain'
    source = ET.SubElement(desc, 'sourceDesc')
    ET.SubElement(source, 'bibl').text = ('Pisma Ojców Apostolskich, Poznań: Fiszer i Majewski, '
        '1924, pp. 206–247; Polona scan, Wikimedia Commons, DjVu pages 216–257.')
    enc = ET.SubElement(header, 'encodingDesc')
    ET.SubElement(enc, 'p').text = ('OCR transcription with corrected recognition errors, joined line-break '
        'hyphenation and normalized whitespace and quotation marks. Translator editorial footnotes and '
        'running page furniture omitted; historical spelling retained. Not independently proofread; recognition errors may remain. See source inventory.')
    text = ET.SubElement(root, 'text')
    body = ET.SubElement(text, 'body')
    edition = ET.SubElement(body, 'div', {'type':'translation','n':EDITION_URN,XML_LANG:'pol'})
    for i, (work, _, _) in enumerate(works, 1):
        epistle = ET.SubElement(edition, 'div', {'type':'textpart','subtype':'epistle','n':str(i)})
        raw = texts[work]
        locations = [(0, 0, 'sal')]
        cursor = 0
        for chapter, sections in enumerate(anchors[work], 1):
            for section, anchor in enumerate(sections, 1):
                index = raw.index(anchor, cursor)
                if index <= locations[-1][0]:
                    raise ValueError(f'Empty or out of order section: {work} {chapter}.{section}')
                locations.append((index, chapter, str(section)))
                cursor = index + len(anchor)
        last = None
        for j, (index, chapter, section) in enumerate(locations):
            if chapter != last:
                container = ET.SubElement(epistle, 'div', {'type':'textpart','subtype':'chapter',
                    'n':'pref' if chapter == 0 else str(chapter)})
                last = chapter
            stop = locations[j+1][0] if j+1 < len(locations) else len(raw)
            passage = raw[index:stop].strip()
            if not passage:
                raise ValueError(f'Empty section: {work} {chapter}.{section}')
            node = ET.SubElement(container, 'div', {'type':'textpart','subtype':'section','n':section})
            ET.SubElement(node, 'p').text = passage
    ET.indent(root, space='  ')
    return ET.tostring(root, encoding='utf-8', xml_declaration=True) + b'\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=SOURCE_DIR/'lisiecki-1924.xml')
    args = parser.parse_args()
    args.output.write_bytes(convert())
