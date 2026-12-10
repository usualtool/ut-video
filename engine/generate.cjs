const { readFileSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

const ROOT = __dirname;
const templateName = process.argv[2];
const propsPath = process.argv[3];
const outPath = process.argv[4];

if (!templateName || !propsPath || !outPath) {
  console.error('usage: node generate.cjs <template> <props.json> <out.tsx>');
  process.exit(1);
}

const tpl = require(join(ROOT, 'templates', templateName, 'template.cjs'));
const props = JSON.parse(readFileSync(propsPath, 'utf8'));
const errors = tpl.validate(props);
if (errors.length) {
  console.error('PROPS_INVALID:\n  ' + errors.join('\n  '));
  process.exit(1);
}
writeFileSync(resolve(outPath), tpl.build(props));
console.log('GENERATED: ' + resolve(outPath) + '  EST: ~' + tpl.estimateSeconds(props) + 's');