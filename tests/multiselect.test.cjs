const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

test('selection, combined results, safety stops and hospital filters work together', () => {
  const nodes = new Map();
  const element = () => ({
    hidden: false, checked: false, disabled: false, open: false,
    className: '', dataset: {}, children: [], innerHTML: '', value: '', style: {},
    classList: { toggle() {} },
    replaceChildren() { this.children = []; },
    append(...items) { this.children.push(...items); },
    querySelector() { return element(); },
    showModal() { this.open = true; },
    focus() {}, scrollIntoView() {}, setAttribute() {}
  });
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const context = vm.createContext({ document: {
    getElementById: get, querySelectorAll: () => [],
    querySelector: () => element(), createElement: element
  } });
  const root = path.resolve(__dirname, '..');
  for (const file of ['hospitals.js', 'rules.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  vm.runInContext(app.split("$('total-hospitals').textContent=")[0], context);
  vm.runInContext(`
    const check=(ok,message)=>{if(!ok)throw Error(message)};
    selectSymptom('cough');selectSymptom('wrist');
    check(state.symptoms.length===2,'Selection replaced earlier symptom');
    selectSymptom('wrist');check(state.symptoms.join(',')==='cough','Toggle off failed');
    selectSymptom('cough');check($('begin').disabled&&$('symptom-input').hidden,'Empty selection');
    startQuiz();check(state.questions.length===0,'Empty selection started quiz');
    selectSymptom('cough');selectSymptom('wrist');startQuiz();
    let steps=0;
    while(!$('quiz').hidden){answerQuestion(state.questions[state.index],'no');check(++steps<30,'Quiz loop')}
    check($('result').innerHTML.includes('기침이 나요')&&$('result').innerHTML.includes('손목'),'Missing symptom result');
    const buttons=$('result-departments').children;
    check(buttons.length===2,'Missing department buttons');
    for(const button of buttons){
      $('only-open').checked=true;button.onclick();
      check(!$('only-open').checked,'Hospital result retained open-only filter');
      check($('hospital-list').children.some(n=>n.dataset.id),'Empty hospital list');
    }
    $('only-open').checked=true;chooseDepartment('내과');
    check($('only-open').checked,'Manual hospital filter was unexpectedly cleared');
    selectSymptom('eye');startQuiz();
    answerQuestion(state.questions[0],'no');
    const danger=state.questions.find(q=>q.originalId==='eyeDanger');
    answerQuestion(danger,'yes');check($('emergency').open&&$('quiz').hidden,'Emergency did not stop quiz');
    resetQuiz();check(!state.symptoms.length&&!state.questions.length,'Reset retained selections');
  `, context);
});
