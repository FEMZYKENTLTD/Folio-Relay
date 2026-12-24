"""Exercise the built Pages site at the root of a repository-style path."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import parse_qs, urlparse

from lxml import etree
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
NS = {'fr': 'urn:example:folio-relay:editions:v1'}
WIDTHS = [320, 390, 768, 1024, 1440]


def check(browser, root, screenshots=None, axe=None):
    context = browser.new_context(viewport={'width': 1440, 'height': 1040}, reduced_motion='reduce')
    context.add_init_script('''Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText() { return Promise.reject(new Error('Denied in this test')); } }
    });''')
    page = context.new_page()
    errors, external = [], []
    origin = urlparse(root).netloc
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda req: external.append(req.url)
            if req.url.startswith(('http:', 'https:')) and urlparse(req.url).netloc != origin else None)
    response = page.goto(root)
    assert response.status == 200
    cards = page.locator('#edition-grid > li')
    expect(cards).to_have_count(8)
    expect(page.get_by_role('status').first).to_have_text('Showing 8 of 8 editions')
    assert page.locator('.hero-figure img').evaluate('(el) => el.complete && el.naturalWidth > 0')
    sheet = ROOT / 'site/data/editions.xsd'
    parser = etree.XMLParser(load_dtd=False, resolve_entities=False, no_network=True)
    schema = etree.XMLSchema(etree.parse(sheet, parser))
    payload = page.locator('#payload')
    assert json.loads(payload.text_content())['editions'][0]['id'] == 'FR-001'
    if screenshots:
        screenshots.mkdir(parents=True, exist_ok=True)
        page.mouse.move(2, 2)
        page.screenshot(path=screenshots / '01-edition-index.png', animations='disabled')
        page.locator('#catalog').screenshot(path=screenshots / '04-catalog-grid.png', animations='disabled')

    search = page.get_by_role('searchbox', name='Search the shelf')
    search.fill('sofia marin')
    expect(cards).to_have_count(1)
    expect(cards.locator('h3')).to_have_text('A Field Guide to Rain')
    page.get_by_label('Availability').select_option('out')
    expect(page.get_by_text('No editions match', exact=False)).to_be_visible()
    page.get_by_role('button', name='Clear filters').click()
    expect(search).to_be_focused()
    expect(cards).to_have_count(8)
    page.get_by_label('Sort by').select_option('newest')
    expect(cards.first.locator('h3')).to_have_text('A Room for Echoes')
    page.get_by_role('button', name='Inspect edition: Margins & Other Places', exact=True).click()
    expect(page.get_by_role('heading', name='Data workbench')).to_be_focused()
    assert parse_qs(urlparse(page.url).query)['edition'] == ['FR-003']
    page.get_by_role('button', name='XML', exact=True).click()
    xml = payload.text_content()
    element = etree.fromstring(xml.encode(), parser)
    schema.assertValid(element)
    assert element.find('.//fr:title', NS).text == 'Margins & Other Places'
    assert '&amp;' in xml
    assert len(element) == 1
    if screenshots:
        page.mouse.move(2, 2)
        page.locator('#workbench').screenshot(path=screenshots / '02-xml-workbench.png', animations='disabled')
    page.get_by_role('button', name='Copy payload').click()
    expect(page.get_by_text('Payload selected.', exact=False)).to_be_visible()
    assert page.evaluate('getSelection().getRangeAt(0).toString()') == xml
    assert page.evaluate('getSelection().toString()').rstrip('\r\n') == xml.rstrip('\r\n')
    with page.expect_download() as done:
        page.get_by_role('button', name='Download', exact=True).click()
    dl = done.value
    assert dl.suggested_filename == 'folio-relay-fr-003.xml'
    assert Path(dl.path()).read_text(encoding='utf-8') == xml
    page.get_by_label('Scope').select_option('full')
    expect(page.get_by_label('Edition', exact=True)).to_be_disabled()
    assert len(etree.fromstring(payload.text_content().encode(), parser)) == 8
    page.get_by_role('button', name='JSON', exact=True).click()
    assert len(json.loads(payload.text_content())['editions']) == 8
    for kind in ('json','xml','xsd'):
        response = page.request.get(root + 'data/editions.' + kind)
        assert response.status == 200
    page.goto(root + '?q=atlas&edition=FR-004&format=xml')
    expect(cards).to_have_count(1)
    expect(page.get_by_role('button', name='XML', exact=True)).to_have_attribute('aria-pressed', 'true')
    assert page.get_by_label('Edition', exact=True).input_value() == 'FR-004'

    for width in WIDTHS:
        page.set_viewport_size({'width': width, 'height': 1000})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
    samples = {}
    if axe:
        for state, width in [('catalog', 1440), ('filtered-mobile', 390), ('workbench', 768)]:
            page.set_viewport_size({'width': width, 'height': 963})
            page.goto(root)
            expect(cards).to_have_count(8)
            if state == 'filtered-mobile': search.fill('void results')
            if state == 'workbench': page.get_by_role('button', name='XML', exact=True).click()
            page.add_script_tag(path=axe)
            report = page.evaluate('''async () => {const audit = await axe.run({runOnly:{type:'tag',
                values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
                return {violations:audit.violations.map(r=>({id:r.id, targets:r.nodes.map(n=>n.target)})),
                  incomplete:audit.incomplete.map(r=>r.id), version:audit.testEngine.version};}''')
            assert not report['violations'], (state, report)
            samples[state] = report
    if screenshots:
        page.set_viewport_size({'width': 390, 'height': 1010})
        page.goto(root)
        expect(cards).to_have_count(8)
        page.screenshot(path=screenshots / '03-mobile.png', animations='disabled')
    assert not errors and not external, (errors, external)
    context.close()

    ctx = browser.new_context()
    p = ctx.new_page()
    pattern = '**/data/editions.json'
    p.route(pattern, lambda route: route.fulfill(status=503, body='Temporarily unavailable'))
    p.goto(root)
    expect(p.get_by_role('heading', name='Catalog couldn’t load')).to_be_visible()
    p.unroute(pattern)
    p.get_by_role('button', name='Retry').click()
    expect(p.locator('#edition-grid > li')).to_have_count(8)
    ctx.close()
    return {'version': browser.version, 'widths': WIDTHS, 'axe': samples, 'scriptErrors': errors,
            'externalRequests': external,
            'passed': ['catalog', 'filter-sort', 'shared view', 'XSD-valid XML preview', 'download',
                       'clipboard fallback', 'fetch retry']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--axe', type=Path)
    parser.add_argument('--screenshots', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT / 'test-results/browser-results.json')
    args = parser.parse_args()
    env = {**os.environ,'HOST':'127.0.0.1','PORT':'0','BASE_PATH':'/folio-relay/'}
    results = {'surface': '/folio-relay/ (local static preview)', 'browsers': {}}
    with subprocess.Popen(['node', 'scripts/serve.mjs'], cwd=ROOT, env=env,
                          stdout=subprocess.PIPE, text=True) as server:
        try:
            assert server.stdout.readline().startswith('Built 10 static files')
            ready = server.stdout.readline().strip()
            assert ready.startswith('Folio Relay: http://127.0.0.1:'), ready
            url = ready.removeprefix('Folio Relay: ')
            with sync_playwright() as play:
                for engine in (play.chromium, play.firefox):
                    with engine.launch() as browser:
                        print(engine.name, browser.version, flush=True)
                        results['browsers'][engine.name] = check(browser, url,
                          args.screenshots if engine.name == 'chromium' else None, args.axe)
        finally:
            server.terminate(); server.wait(timeout=5)
    with (ROOT/'site/data/editions.json').open('rb') as f:
        results['catalogSha256'] = hashlib.file_digest(f,'sha256').hexdigest()
    args.out.parent.mkdir(parents=True,exist_ok=True)
    args.out.write_text(json.dumps(results,indent=2)+'\n',encoding='utf-8')
    print('Pages-style browser checks passed:', args.out)


if __name__ == '__main__':
    main()
