const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const context = vm.createContext({});
for (const file of ['hospitals.js', 'rules.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
}
const { hospitals, symptoms, questions, yesno, recommend } = vm.runInContext(
  '({hospitals:HOSPITALS,symptoms:SYMPTOMS,questions:QUESTION_SETS,yesno:YESNO,recommend})',
  context
);
const departments = new Set(hospitals.flatMap(h => h.departments));

test('every listed department has a symptom and a reachable recommendation', () => {
  const labelled = new Set(symptoms.flatMap(s => s.departments));
  const reachable = new Set();
  for (const symptom of symptoms) {
    assert.ok(questions[symptom.id]?.length, `Missing questions: ${symptom.id}`);
    for (const department of symptom.departments) {
      assert.ok(departments.has(department), `No hospital for ${department}`);
    }
    // Enumerate non-urgent paths; emergency paths must stop before recommendation.
    function visit(index, answers) {
      const q = questions[symptom.id][index];
      if (!q) {
        const result = recommend(symptom.id, answers);
        if (result.department) {
          assert.ok(departments.has(result.department), `No hospital: ${result.department}`);
          assert.ok(symptom.departments.includes(result.department), `Unlabelled result: ${symptom.id}`);
          reachable.add(result.department);
        }
        return;
      }
      for (const { value } of q.options || yesno) {
        if ((q.emergency || q.urgent) && value === 'yes') continue;
        if ((q.uncertainUrgent || q.uncertainEmergency) && value === 'unknown') continue;
        visit(index + 1, { ...answers, [q.id]: value });
      }
    }
    visit(0, {});
  }
  for (const department of departments) {
    assert.ok(labelled.has(department), `No symptom label: ${department}`);
    assert.ok(reachable.has(department), `No reachable recommendation: ${department}`);
  }
});

test('Sambu appears only in dermatology', () => {
  const sambu = hospitals.find(h => h.id === 'sambu');
  assert.equal(sambu.department, '피부과');
  assert.equal(sambu.fields, '피부과');
  assert.equal(sambu.departments.join(','), '피부과');
});

test('uncertain immediate safety risks use the emergency path', () => {
  const q = questions.mental.find(q => q.id === 'mentalDanger');
  assert.ok(q.emergency && q.uncertainEmergency);
});

test('combined symptoms keep repeated question IDs and answers separate', () => {
  vm.runInContext(`
    const combined=buildQuestions(['dizzy','cough','throat'],'열');
    if(new Set(combined.map(q=>q.id)).size!==combined.length)throw Error('Duplicate IDs');
    if(combined.filter(q=>q.id==='danger').length!==1)throw Error('Repeated danger question');
    if(combined.filter(q=>q.id==='extraFever').length!==1)throw Error('Repeated keyword question');
    const answers={'dizzy:feeling':'spin','dizzy:duration':'no','cough:duration':'yes','cough:noseSign':'yes','throat:fever':'no',extraFever:'no'};
    const recommendations=recommendSymptoms(['dizzy','cough','throat'],combined,answers);
    if(recommendations[0].department!=='이비인후과'||recommendations[1].department!=='내과')throw Error('Answers leaked between symptoms');
    if(answersForSymptom(combined,answers,'throat').fever!=='no')throw Error('Throat answer lost');
  `, context);
});
