import json
import pathlib
import unittest

import quickjs

ROOT = pathlib.Path(__file__).resolve().parents[1]

DOM_STUB = r"""
var window = {};
function makeElement(name) {
  return {
    name: name,
    innerHTML: '',
    textContent: '',
    value: '',
    files: [],
    dataset: {scenario: name},
    classList: {toggle: function(){}, remove: function(){}, add: function(){}},
    style: {setProperty: function(){}},
    addEventListener: function(){}
  };
}
var elements = {};
var scenarioButtons = ['copy','entity','ordered','temporal','clean'].map(makeElement);
var document = {
  querySelector: function(sel) {
    if (!elements[sel]) elements[sel] = makeElement(sel);
    return elements[sel];
  },
  querySelectorAll: function(sel) {
    return sel === '.scenario-button' ? scenarioButtons : [];
  }
};
var console = {error: function(){}, log: function(){}};
"""

SCENARIO_EVAL = r"""
var D = window.DataLeakageGuard;
var data = D.scenarioData(SCENARIO);
var train = D.parseCsv(data.train);
var test = D.parseCsv(data.test);
var analysis = D.analyze(
  Object.assign({}, train),
  Object.assign({}, test),
  {entity: 'customer_id', time: 'event_time', target: 'churned'}
);
JSON.stringify({
  score: analysis.score,
  level: analysis.level,
  verdictTitle: analysis.verdictTitle,
  exactRows: analysis.exact.rows,
  nearRows: analysis.near.rows,
  sharedEntities: analysis.entity.sharedCount,
  orderedEntities: analysis.time.orderedEntities,
  interleavedEntities: analysis.time.interleavedEntities,
  reverseEntities: analysis.time.reverseEntities,
  strictlyOrdered: analysis.time.strictlyOrdered
});
"""


class AnalysisScenarioTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.context = quickjs.Context()
        cls.context.eval(DOM_STUB + (ROOT / "app.js").read_text())

    def scenario(self, name):
        script = SCENARIO_EVAL.replace("SCENARIO", json.dumps(name))
        return json.loads(self.context.eval(script))

    def test_copied_rows_are_high_risk(self):
        result = self.scenario("copy")
        self.assertEqual(result["level"], "danger")
        self.assertEqual(result["exactRows"], 7)
        self.assertLess(result["score"], 65)

    def test_ordered_repeated_entities_are_not_called_contamination(self):
        result = self.scenario("ordered")
        self.assertEqual(result["level"], "safe")
        self.assertEqual(result["orderedEntities"], 15)
        self.assertTrue(result["strictlyOrdered"])
        self.assertIn("separated by time", result["verdictTitle"])
        self.assertGreaterEqual(result["score"], 85)

    def test_temporal_inversion_is_high_risk(self):
        result = self.scenario("temporal")
        self.assertEqual(result["level"], "danger")
        self.assertEqual(result["reverseEntities"], 12)
        self.assertLess(result["score"], 65)

    def test_clean_split_is_low_risk(self):
        result = self.scenario("clean")
        self.assertEqual(result["level"], "safe")
        self.assertEqual(result["exactRows"], 0)
        self.assertEqual(result["sharedEntities"], 0)
        self.assertEqual(result["score"], 100)


if __name__ == "__main__":
    unittest.main()
