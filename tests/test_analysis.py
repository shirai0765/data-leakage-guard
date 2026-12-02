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

ANALYSIS_SHAPE = r"""
JSON.stringify({
  score: analysis.score,
  level: analysis.level,
  verdictTitle: analysis.verdictTitle,
  exactRows: analysis.exact.rows,
  featureRows: analysis.feature.rows,
  nearRows: analysis.near.rows,
  sharedEntities: analysis.entity.sharedCount,
  orderedEntities: analysis.time.orderedEntities,
  interleavedEntities: analysis.time.interleavedEntities,
  reverseEntities: analysis.time.reverseEntities,
  unknownEntities: analysis.time.unknownEntities || 0,
  strictlyOrdered: analysis.time.strictlyOrdered,
  maxAssociation: analysis.maxAssociation,
  proxyColumn: analysis.targetProxy.length ? analysis.targetProxy[0].column : ''
});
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
""" + ANALYSIS_SHAPE

CUSTOM_EVAL = r"""
var D = window.DataLeakageGuard;
var train = D.parseCsv(TRAIN_CSV);
var test = D.parseCsv(TEST_CSV);
var analysis = D.analyze(Object.assign({}, train), Object.assign({}, test), ROLES);
""" + ANALYSIS_SHAPE

DEFAULT_ROLES = {"entity": "customer_id", "time": "event_time", "target": "target"}


class AnalysisScenarioTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.context = quickjs.Context()
        cls.context.eval(DOM_STUB + (ROOT / "app.js").read_text())

    def scenario(self, name):
        script = SCENARIO_EVAL.replace("SCENARIO", json.dumps(name))
        return json.loads(self.context.eval(script))

    def custom(self, train_csv, test_csv, roles=None):
        script = CUSTOM_EVAL.replace("TRAIN_CSV", json.dumps(train_csv))
        script = script.replace("TEST_CSV", json.dumps(test_csv))
        script = script.replace("ROLES", json.dumps(roles or DEFAULT_ROLES))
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

    def test_no_common_columns_is_not_exact_overlap(self):
        result = self.custom(
            "a,target\n1,0\n2,1\n",
            "b,target\n1,0\n2,1\n",
            {"entity": "", "time": "", "target": "target"},
        )
        self.assertEqual(result["exactRows"], 0)

    def test_exact_rows_and_entities_are_case_and_space_sensitive(self):
        result = self.custom(
            "customer_id,event_time,feature,target\nABC,2023-01-01,10,0\n",
            "customer_id,event_time,feature,target\nabc,2023-01-01,10,0\n",
        )
        self.assertEqual(result["exactRows"], 0)
        self.assertEqual(result["sharedEntities"], 0)

    def test_excel_serial_dates_keep_time_order(self):
        result = self.custom(
            "customer_id,event_time,feature,target\nU1,44927,10,0\n",
            "customer_id,event_time,feature,target\nU1,2023-01-02,11,0\n",
        )
        self.assertTrue(result["strictlyOrdered"])
        self.assertEqual(result["reverseEntities"], 0)
        self.assertEqual(result["orderedEntities"], 1)

    def test_missing_entity_timestamp_is_not_counted_as_legitimate(self):
        result = self.custom(
            "customer_id,event_time,feature,target\nU1,2023-01-01,10,0\nU2,2023-01-01,20,1\n",
            "customer_id,event_time,feature,target\nU1,2023-02-01,11,0\nU2,,21,1\n",
        )
        self.assertEqual(result["orderedEntities"], 1)
        self.assertEqual(result["unknownEntities"], 1)
        self.assertNotIn("separated by time", result["verdictTitle"])

    def test_numeric_feature_with_categorical_target_can_be_detected(self):
        rows = []
        for i in range(12):
            target = "yes" if i % 2 else "no"
            feature = 100 if target == "yes" else 1
            rows.append(f"U{i},2023-01-{i + 1:02d},{feature},{target}")
        train = "customer_id,event_time,feature,target\n" + "\n".join(rows) + "\n"
        result = self.custom(train, train)
        self.assertEqual(result["proxyColumn"], "feature")
        self.assertGreater(result["maxAssociation"], 0.95)

    def test_large_datetime_dataset_does_not_overflow_min_max(self):
        script = r"""
var D = window.DataLeakageGuard;
var headers = ['customer_id','event_time','feature','target'];
function rows(prefix, count, start) {
  var out = [];
  for (var i = 0; i < count; i++) out.push([prefix + (i % 100), '2023-01-01', String(i % 7), '0']);
  return out;
}
var analysis = D.analyze(
  {headers: headers, rows: rows('T', 150000, 0)},
  {headers: headers, rows: rows('X', 20, 0)},
  {entity:'customer_id',time:'event_time',target:'target'}
);
JSON.stringify({score: analysis.score, trainMin: analysis.time.trainMin, available: analysis.time.available});
"""
        result = json.loads(self.context.eval(script))
        self.assertTrue(result["available"])
        self.assertTrue(result["trainMin"])

    def test_feature_overlap_is_found_when_test_csv_has_no_target(self):
        result = self.custom(
            "feature,target\n10,0\n20,1\n",
            "feature\n10\n20\n",
            {"entity": "", "time": "", "target": "target"},
        )
        self.assertEqual(result["featureRows"], 2)

    def test_nanosecond_timestamps_keep_time_order(self):
        result = self.custom(
            "customer_id,event_time,feature,target\nU1,1672531200000000000,10,0\n",
            "customer_id,event_time,feature,target\nU1,1675209600000000000,11,0\n",
        )
        self.assertTrue(result["strictlyOrdered"])
        self.assertEqual(result["orderedEntities"], 1)

    def test_year_only_timestamps_keep_time_order(self):
        result = self.custom(
            "customer_id,event_time,feature,target\nU1,2023,10,0\n",
            "customer_id,event_time,feature,target\nU1,2024,11,0\n",
        )
        self.assertTrue(result["strictlyOrdered"])
        self.assertEqual(result["orderedEntities"], 1)

    def test_unique_date_target_does_not_create_false_perfect_association(self):
        rows = []
        for i in range(12):
            feature = 100 if i % 2 else 1
            rows.append(f"U{i},2023-01-{i + 1:02d},{feature},2023-01-{i + 1:02d}")
        train = "customer_id,event_time,feature,target\n" + "\n".join(rows) + "\n"
        result = self.custom(train, train)
        self.assertLess(result["maxAssociation"], 0.5)

    def test_partial_feature_schema_is_not_called_full_feature_overlap(self):
        result = self.custom(
            "feature_a,feature_b,target\n10,1,0\n20,2,1\n",
            "feature_a,target\n10,0\n20,1\n",
            {"entity": "", "time": "", "target": "target"},
        )
        self.assertEqual(result["featureRows"], 0)

    def test_blank_feature_rows_are_not_feature_overlap_evidence(self):
        result = self.custom(
            "customer_id,event_time,feature,target\nT1,2023-01-01,,0\n",
            "customer_id,event_time,feature,target\nX1,2023-01-02,,1\n",
        )
        self.assertEqual(result["featureRows"], 0)


if __name__ == "__main__":
    unittest.main()
