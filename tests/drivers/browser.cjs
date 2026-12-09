const { expect } = require('../../app/node_modules/@playwright/test');

function chapterPath({ locale, translation, book, chapter }) {
  return `/${locale}/Biblia/${translation}/${book}/${chapter}/`;
}

function browserReader(page, baseURL, { staticPages = false } = {}) {
  const markers = verse => page.locator(`#v${verse} sup a`);
  return {
    async openPassage(passage) {
      await page.goto(new URL(chapterPath(passage) + '#v' + passage.verse, baseURL).href);
      await expect(page.locator('html')).toHaveAttribute('lang', passage.locale);
    },

    async assertMarkers(verse, labels) {
      await expect(markers(verse)).toHaveText(labels);
    },

    async followNote(passage, position, note) {
      const { locale, book, chapter, verse } = passage;
      const path = `/${locale}/Biblia/Werset/${book}/${chapter}/${verse}/#note-${note.number}`;
      const url = new URL(path, baseURL).href;
      const marker = markers(verse).nth(position);
      const precedingWord = await marker.evaluate((link, id) => {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById(id));
        range.setEndBefore(link);
        return range.toString().trimEnd().split(/\s+/).at(-1);
      }, 'v' + verse);
      expect(precedingWord).toBe(note.after);
      await expect(marker).toHaveAttribute('href', path);
      if (staticPages) {
        const [response] = await Promise.all([page.waitForResponse(url.split("#")[0]), marker.click()]);
        expect(response.status()).toBe(200);
      } else {
        await marker.click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.locator('blockquote')).toHaveText(note.text);
        const label = locale === 'pl' ? 'Otwórz pełną stronę' : 'Open full page';
        const fullPage = dialog.getByRole('link', { name: label, exact: true });
        await expect(fullPage).toHaveAttribute('href', path);
        await fullPage.click();
      }
      await expect(page).toHaveURL(url);
      await expect(page.locator('main blockquote:visible')).toHaveText(note.text);
      const returnPath = chapterPath(passage) + '#v' + verse;
      await page.locator(`main a[href="${returnPath}"]:visible`).click();
      await expect(page).toHaveURL(new URL(returnPath, baseURL).href);
    }
  };
}

module.exports = { browserReader };
