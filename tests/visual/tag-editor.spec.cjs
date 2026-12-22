const {test,expect}=require('../../app/node_modules/@playwright/test');
const config=require('../../app/src/app-config.json');
const locales={en:require('../../app/src/i18n/en.json').tagEditor,pl:require('../../app/src/i18n/pl.json').tagEditor};
const sample='---\nfragments:\n  - Mt1,18-25\n---\n\n# Agape\n\nἀγάπη\n';
const fullWorkspace = require('node:path').join(__dirname,'full-workspace.css');

// Expand only the capture layout, before measuring/scrolling the locator.
// The editor can nearly fill the viewport (825px on an 840px desktop).
// The real reader's header scroll-padding would reserve extra blank space,
// clipping the bottom of an otherwise complete screenshot. Never accept that
// as a new visual baseline. Restore the actual workspace before other actions.
async function captureEditor(page,editor,name) {
  const layout=await page.addStyleTag({path:fullWorkspace});
  const padding=await page.addStyleTag({content:'html { scroll-padding-top:0 !important; scroll-behavior:auto !important; }'});
  try {
    await editor.evaluate(node=>node.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'}));
    const geometry=await editor.evaluate(node=>{
      const {top,bottom,height}=node.getBoundingClientRect();
      return {top,bottom,height,viewport:innerHeight,documentBottom:bottom+scrollY,documentHeight:document.documentElement.scrollHeight};
    });
    expect(geometry.top).toBeGreaterThanOrEqual(-1);
    if(geometry.height<=geometry.viewport) expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewport+1);
    expect(geometry.documentBottom).toBeLessThanOrEqual(geometry.documentHeight+1);
    await expect.soft(editor).toHaveScreenshot(name);
  } finally {
    await padding.evaluate(node=>node.remove());
    await layout.evaluate(node=>node.remove());
    await page.evaluate(()=>window.scrollTo(0,0));
  }
}

async function mockNative(page,protectedBranch=false) {
  await page.addInitScript(({sample,config,protectedBranch})=>{
    const proof=(markdown,mark)=>({markdown,blobSha:mark.repeat(40),commitSha:'c'.repeat(40)});
    const fixture=window.tagFixture={allow:true,protectedBranch,puts:[],files:{'tags/Agape.md':proof(sample,'a')}};
    const proposals=JSON.parse(sessionStorage.getItem('mock-tag-proposals')??'{}');
    window.__TAURI__={core:{invoke:async(command,args={})=>{
      if(command==='github_status') return {configured:true,user:{id:71,login:'reader-test'}};
      if(command==='github_tag_access') return {repositoryId:config.repositoryId,branch:'master',canWrite:fixture.allow,canPropose:fixture.allow,protected:fixture.protectedBranch};
      if(command==='github_get_tag') return fixture.files[args.path]??null;
      if(command==='github_list_tag_submissions') return Object.values(proposals);
      if(command==='github_find_tag_submission') return proposals[args.operationId]??null;
      if(command==='github_put_tag') {
        if(!fixture.allow) throw Error('BLOCKED_PERMISSION');
        fixture.puts.push(args);
        if(args.mode==='proposal') {
          const pr={...proof(args.markdown,'b'),path:args.path,operationId:args.operationId,state:'awaiting-review',pullRequestUrl:'https://github.com/'+config.repository+'/pull/17'};
          proposals[args.operationId]=pr;
          sessionStorage.setItem('mock-tag-proposals',JSON.stringify(proposals));
          return pr;
        }
        fixture.files[args.path]=proof(args.markdown,'b');
        return {...fixture.files[args.path],state:'awaiting-publication'};
      }
      if(command==='read_public'){
        const {name,params}=args;
        if(name==='tags')return [{slug:'Agape',title:'Agape'}];
        if(name==='tagMarkdown')return params[0]==='Agape' ? [{markdown:sample}] : [];
        if(name==='tagBibleRange'||name==='tagFatherRange')
          return [{n:['J','Mt','Ef'].includes(params[0]) ? params[3]-params[2]+1 : 0}];
        return [];
      }
      throw Error('Unexpected native command '+command);
    }}};
  },{sample,config,protectedBranch});
}

async function fromVerse(page,locale) {
  await page.goto('/'+locale+'/Biblia/Werset/J/3/16/');
  await page.getByRole('link',{name:locales[locale].addToTag,exact:true}).click();
  const editor=page.locator('#tag-editor'), t=locales[locale];
  await expect(editor.getByLabel(t.range,{exact:true})).toHaveValue('J3,16');
  return editor;
}

for(const [locale,t] of Object.entries(locales)) {
  test(locale+' verse tagging keeps a draft after GitHub revokes access',async({page})=>{
    await mockNative(page);
    const editor=await fromVerse(page,locale);
    await expect(editor.getByLabel(t.markdown)).toHaveValue(sample);
    await editor.getByRole('button',{name:t.stageAdd}).click();
    await expect(editor.getByRole('status')).toHaveText(t.saved);
    await expect(editor.getByLabel(t.markdown)).toHaveValue(sample.replace('  - Mt1,18-25\n','  - Mt1,18-25\n  - J3,16\n'));
    await captureEditor(page,editor,'tag-editor-'+locale+'-pending.png');
    await page.evaluate(()=>{window.tagFixture.allow=false;});
    await editor.getByRole('button',{name:t.send}).click();
    await expect(editor.getByRole('status')).toHaveText(t.denied);
    await expect(editor.getByLabel(t.markdown)).toHaveAttribute('readonly','');
    await expect(editor.getByRole('button',{name:t.export})).toBeVisible();
    await expect(editor.getByRole('button',{name:t.send})).toHaveCount(0);
    expect(await page.evaluate(()=>window.tagFixture.puts)).toEqual([]);
    await editor.getByRole('button',{name:t.export}).scrollIntoViewIfNeeded();
    await expect(editor.getByRole('button',{name:t.export})).toBeInViewport();
    await captureEditor(page,editor,'tag-editor-'+locale+'-revoked.png');
  });
}

test('a protected new Ignatius tag is recovered from its open proposal',async({page})=>{
  await mockNative(page,true);
  const t=locales.en;
  await page.goto('/en/Ojcowie/Ignatius/Ef/0/');
  await page.getByRole('link',{name:t.addToTag,exact:true}).first().click();
  const editor=page.locator('#tag-editor');
  await expect(editor.getByLabel(t.range,{exact:true})).toHaveValue('Ignatius/Ef0,1');
  await editor.getByRole('combobox').selectOption('');
  await editor.getByLabel(t.fileName).fill('agape');
  await editor.getByRole('button',{name:t.stageAdd}).click();
  await expect(editor.getByRole('status')).toHaveText(t.exists);
  await editor.getByLabel(t.fileName).fill('Ephesus');
  await editor.getByRole('button',{name:t.stageAdd}).click();
  await expect(editor.getByRole('status')).toContainText(t.saved);
  await expect(editor.getByRole('button',{name:t.send})).toHaveCount(0);
  page.once('dialog',dialog=>dialog.accept());
  await editor.getByRole('button',{name:t.propose}).click();
  await expect(editor.getByRole('status')).toContainText(t.review);
  await expect(editor.getByRole('link',{name:'Pull request #17'})).toHaveAttribute('href','https://github.com/'+config.repository+'/pull/17');
  expect(await page.evaluate(()=>window.tagFixture.puts.map(p=>[p.mode,p.path,p.fragments]))).toEqual([['proposal','tags/Ephesus.md',['Ignatius/Ef0,1']]]);
  await page.reload();
  await editor.getByRole('combobox').selectOption('Ephesus');
  await expect(editor.getByRole('status')).toContainText(t.review);
  await expect(editor.getByLabel(t.markdown)).toHaveValue(/Ignatius\/Ef0,1/);
  await expect(editor.getByRole('button',{name:t.export})).toHaveCount(0);
});

test('an exact Markdown edit preserves both versions through a conflict',async({page})=>{
  await mockNative(page);
  const editor=await fromVerse(page,'en'),t=locales.en;
  const draft=sample+'Local paragraph.\n',other=sample+'Remote paragraph.\n';
  await editor.getByLabel(t.markdown).fill(draft);
  await editor.getByRole('button',{name:t.save}).click();
  await expect(editor.getByRole('status')).toHaveText(t.saved);
  await page.evaluate(other=>{window.tagFixture.files['tags/Agape.md']={markdown:other,blobSha:'f'.repeat(40),commitSha:'e'.repeat(40)};},other);
  await editor.getByRole('button',{name:t.send}).click();
  await expect(editor.getByRole('status')).toHaveText(t.conflict);
  await editor.getByText(t.remote,{exact:true}).click();
  await expect(editor.getByText(other,{exact:true})).toBeVisible();
  const merged=other+'Local paragraph.\n';
  await editor.getByLabel(t.markdown).fill(merged);
  await editor.getByRole('button',{name:t.resolve}).click();
  await expect(editor.getByRole('status')).toHaveText(t.saved);
  await editor.getByRole('button',{name:t.send}).click();
  await expect(editor.getByRole('status')).toHaveText(t.publication);
  expect(await page.evaluate(()=>window.tagFixture.files['tags/Agape.md'].markdown)).toBe(merged);
});

test('public tag catalog is read-only',async({page})=>{
  await page.goto('/en/Tag/');
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await expect(page.locator('#tag-editor')).toHaveCount(0);
  await expect(page.getByRole('link',{name:locales.en.addToTag})).toHaveCount(0);
});

