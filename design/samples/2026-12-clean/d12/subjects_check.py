"""Exercise the local D12 subject browser. Start on the ready learner view."""
def check(page):
    browser = page.locator('#sub-browser')
    subject_ids = ['reading','writing','math','science','social-studies','geography',
                   'social','executive-function','speech','life']
    extras = ['coding','music','art','physical-education','world-languages','engineering']
    cards = browser.locator('[data-subject]')
    ids = lambda: cards.evaluate_all('buttons=>buttons.map(b=>b.dataset.subject)')
    assert ids() == subject_ids
    browser.locator('[data-subject=math]').click()
    assert browser.locator('h1').inner_text() == 'Math'
    assert browser.locator('[data-topic]').count() == 17
    browser.locator('[data-topic=fractions-decimals]').click()
    assert browser.locator('h1').inner_text() == 'Fractions and decimals'
    first = browser.locator('[data-skill="ccss.math.3.nf.a.1"]')
    first.locator('summary').press('Enter')
    assert first.locator('p').is_visible()
    assert '4 equal parts' in first.inner_text()
    browser.locator('.sub-up').click()
    assert browser.locator(':focus').get_attribute('data-topic') == 'fractions-decimals'
    browser.locator('.sub-up').press('Space')
    assert browser.locator(':focus').get_attribute('data-subject') == 'math'
    browser.locator('[data-subject=writing]').click()
    browser.locator('[data-topic=handwriting-transcription]').click()
    assert browser.get_by_role('link',name='Practice handwriting').get_attribute('href') == 'handwriting.html'
    adult=page.locator('#sub-adult')
    assert adult.locator('input').count() == 6
    adult.locator('summary').click()
    for key in extras:
        adult.locator(f'input[value="{key}"]').check()
    adult.locator('#sub-apply').click()
    assert ids() == subject_ids + extras
    assert browser.locator('h1:focus').count() == 1
    counts = browser.evaluate("""root=>{
      const topics=[],skills=new Set();
      const keys = (kind) => [...root.querySelectorAll('[data-'+kind+']')].map(n=>n.dataset[kind]);
      const choose = (kind,key) => root.querySelector('[data-'+kind+'="'+key+'"]').click();
      const back = () => root.querySelector('.sub-up').click();
      const verify = () => {
        if(document.documentElement.scrollWidth>innerWidth)throw Error('horizontal overflow');
        for (const b of root.querySelectorAll('button,summary,a')) {
          const min = parseFloat(getComputedStyle(b).getPropertyValue('--target'));
          if (Math.min(b.offsetHeight,b.offsetWidth)<min) throw Error('small control '+b.innerText);
        }
      };
      verify();
      for(const subject of keys('subject')){
        choose('subject',subject);
        if(!keys('topic').length)throw Error(subject);
        verify();
        for(const topic of keys('topic')){
          choose('topic',topic);
          topics.push([subject,topic]);
          if(!keys('skill').length)throw Error(topic);
          for(const skill of keys('skill')){
            const d=root.querySelector('[data-skill="'+skill+'"]');
            d.querySelector('summary').click();
            if(!d.open || !d.querySelector('p').innerText.trim()) throw Error(skill);
            skills.add(skill);
          }
          verify(); back();
        }
        back();
      }
      return [topics.length,skills.size];
    }""")
    assert counts == [100,326],counts
    adult.locator('summary').click()
    for key in extras:
        adult.locator(f'input[value="{key}"]').uncheck()
    adult.locator('#sub-apply').click()
    assert ids() == subject_ids
