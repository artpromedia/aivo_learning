"""Call check(page) after opening homework.html in the offline browser."""
def check(page):
    el = page.locator
    def click(name):
        el('#hw-' + name).click()

    def fit():
        bad = page.locator('#hw15 :is(button,textarea,select)').evaluate_all("""items => items
          .filter(e => e.offsetWidth)
          .filter(e => {
            const r = e.getBoundingClientRect();
            const floor = parseInt(getComputedStyle(e).getPropertyValue('--target'));
            return r.width < floor || r.height < floor || r.left < 0 || r.right > innerWidth
              || e.scrollWidth > e.clientWidth + 1
          }).map(e => e.id)""")
        assert not bad, bad
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    assert el('#hw-photo').get_attribute('aria-pressed') == 'true'
    assert not el('#hw15 input[type=file]').count()
    photo = el('#hw-question').input_value()
    assert 'sunlight' in photo and not el('#hw-sources').evaluate('node => node.open')
    fit()
    click('review')
    assert el('#hw-subject').input_value() == 'Science'
    assert el('#hw-copy').inner_text() == photo
    fit()
    click('edit')
    click('type')
    click('review')
    assert el('#hw-question').evaluate('node => node === document.activeElement')
    assert el('#hw-note').inner_text()
    click('example')
    math = el('#hw-question').input_value()
    click('review')
    assert el('#hw-subject').input_value() == 'Math'
    click('start')
    click('hint')
    assert 'circle' in el('#hw-log p:last-child').inner_text()
    click('reread')
    assert 'last sentence' in el('#hw-log p:last-child').inner_text()
    click('ask')
    assert el('#hw-idea').evaluate('node => node === document.activeElement')
    el('#hw-idea').fill('Tell me the answer')
    click('ask')
    coach = el('#hw-log p:not(.hw-you)').all_inner_texts()
    assert len(coach) == 4 and 'tried' in coach[-1]
    assert all('6' not in line and 'six' not in line.lower() for line in coach)
    fit()
    click('return')
    click('edit')
    click('school')
    assert el('#hw-question').evaluate('node => node.readOnly')
    assert el('#hw-question').input_value() == photo
    el('#hw-assignment').select_option(index=1)
    assert el('#hw-question').input_value() == math
    click('review')
    click('start')
    assert el('#hw-task').inner_text() == math
    assert el('#hw-log p').count() == 1
    click('return')
    click('edit')
    click('type')
    assert el('#hw-question').input_value() == math
    probe = 'How do I compare <b>these</b> ideas?'
    el('#hw-question').fill(probe)
    click('review')
    assert not el('#hw-subject').input_value() and not el('#hw-copy b').count()
    click('start')
    assert el('#hw-subject').evaluate('node => node === document.activeElement')
    el('#hw-subject').select_option(label='Reading')
    click('start')
    assert el('#hw-topic').inner_text() == 'Reading'
    assert el('#hw-task').inner_text() == probe and el('#hw-log p').count() == 1
    el('#hw-idea').fill('I could look at the first example.')
    click('ask')
    assert el('#hw-log p').count() == 3
    click('return')
    click('edit')
    click('photo')
    assert el('#hw-question').input_value() == photo
    el('#hw-question').fill(photo + ' Explain your plan.')
    click('review')
    el('#hw-subject').select_option(label='Science')
    click('start')
    assert el('#hw-task').inner_text().endswith('Explain your plan.')
    assert el('#hw-log p').count() == 1
    fit()
