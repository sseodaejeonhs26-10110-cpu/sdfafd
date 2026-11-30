const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');

for (const legacyGuide of [false, true]) {
  test(`full page startup renders symptoms and hospitals${legacyGuide ? ' with older guide files' : ''}`, () => {
    let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    let rules = fs.readFileSync(path.join(root, 'rules.js'), 'utf8');
    if (legacyGuide) {
      html = html.replace(/<details class="department-guide"[\s\S]*?<\/details>/, '')
        .replace(/<p id="department-description"[^>]*>[\s\S]*?<\/p>/, '');
      rules = rules.slice(rules.indexOf('const SYMPTOMS'));
    }
    const element = () => ({
      innerHTML: '', textContent: '', checked: false, hidden: false, dataset: {},
      children: [], style: {}, classList: { toggle() {} },
      append(...items) { this.children.push(...items); },
      replaceChildren() { this.children = []; }, querySelector() { return element(); },
      scrollIntoView() {}, setAttribute() {}
    });
    const nodes = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m => [m[1], element()]));
    const context = vm.createContext({
      window: {}, navigator: {}, setInterval() {},
      document: {
        getElementById: id => nodes.get(id) || null,
        createElement: element, querySelectorAll: () => [], querySelector: () => element()
      }
    });
    vm.runInContext(fs.readFileSync(path.join(root, 'hospitals.js'), 'utf8'), context);
    vm.runInContext(rules, context);
    vm.runInContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), context);
    assert.match(nodes.get('symptoms').innerHTML, /data-id="cough"/);
    assert.match(nodes.get('department-filters').innerHTML, /피부과/);
    assert.ok(nodes.get('hospital-list').children.filter(c => c.dataset.id).length >= 14);
    vm.runInContext("chooseDepartment('피부과')", context);
    assert.ok(nodes.get('hospital-list').children.some(c => c.dataset.id === 'sambu'));
  });
}
