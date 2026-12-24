"""Validate the actual build artifact and compare every value after parsing each format."""
from copy import deepcopy
import json
from pathlib import Path
from lxml import etree

SITE = Path(__file__).resolve().parents[1] / 'site' / 'data'
NS = '{urn:example:folio-relay:editions:v1}'
parser = etree.XMLParser(resolve_entities=False, load_dtd=False, no_network=True)
schema = etree.XMLSchema(etree.parse(SITE / 'editions.xsd', parser))
root = etree.parse(SITE / 'editions.xml', parser).getroot()
schema.assertValid(root)
assert root.tag == NS + 'editions'
expected = json.loads((SITE / 'editions.json').read_text(encoding='utf-8'))
actual = {'schemaVersion': int(root.get('version')), 'editions': []}
for edition in root:
    data = {'id': edition.get('code'), 'available': edition.get('available') == 'true'}
    for child in edition:
        key = etree.QName(child).localname
        data[key] = int(child.text) if key in ('year', 'pages') else child.text
    actual['editions'].append(data)
assert actual == expected
single = deepcopy(root)
for child in list(single)[1:]:
    single.remove(child)
schema.assertValid(single)
invalid = deepcopy(root)
invalid[1].set('code', invalid[0].get('code'))
assert not schema.validate(invalid), 'duplicate code accepted'
invalid = deepcopy(root)
invalid[0].find(NS + 'pages').text = '24.5'
assert not schema.validate(invalid), 'fractional pages accepted'
print(f"XSD valid: full and single edition. Round-trip equality: {len(actual['editions'])} records. Two negative checks passed.")
