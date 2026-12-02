(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const HEADERS = [
    "customer_id",
    "event_time",
    "age",
    "plan",
    "sessions_30d",
    "avg_session_min",
    "support_tickets",
    "discount_pct",
    "churned"
  ];

  const state = {
    train: null,
    test: null,
    scenario: "copy",
    analysis: null
  };

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function makeRow(customer, day, month, age, plan, sessions, minutes, tickets, discount, churned) {
    return [
      customer,
      `2025-${pad(month)}-${pad(day)}`,
      String(age),
      plan,
      String(sessions),
      minutes.toFixed(1),
      String(tickets),
      String(discount),
      String(churned)
    ];
  }

  function baseRow(i, customer, month, dayOffset = 0) {
    const plans = ["free", "basic", "pro", "team"];
    const age = 21 + ((i * 7) % 38);
    const plan = plans[i % plans.length];
    const sessions = 2 + ((i * 5) % 34);
    const minutes = 4 + ((i * 11) % 38) + (i % 3) * 0.3;
    const tickets = (i * 3) % 5;
    const discount = [0, 0, 5, 10, 15][i % 5];
    const churned = sessions < 10 || tickets > 3 ? 1 : 0;
    return makeRow(customer, 1 + ((i * 3 + dayOffset) % 27), month, age, plan, sessions, minutes, tickets, discount, churned);
  }

  function scenarioData(name) {
    const train = [];
    const test = [];

    for (let i = 0; i < 24; i += 1) {
      train.push(baseRow(i, `C${pad(i + 1)}`, 8));
    }

    if (name === "copy") {
      for (let i = 0; i < 7; i += 1) test.push([...train[i + 3]]);
      for (let i = 7; i < 17; i += 1) test.push(baseRow(i + 40, `C${pad(i + 41)}`, 9));
    }

    if (name === "entity") {
      for (let i = 0; i < 16; i += 1) {
        const source = train[i % 14];
        const row = [...source];
        row[4] = String(Math.max(1, Number(row[4]) + (i % 4) - 1));
        row[5] = (Number(row[5]) + (i % 3) * 0.4).toFixed(1);
        const sourceDay = Number(source[1].slice(-2));
        row[1] = `2025-08-${pad(Math.min(28, Math.max(1, sourceDay + (i % 5) - 2)))}`;
        test.push(row);
      }
    }

    if (name === "ordered") {
      for (let i = 0; i < 16; i += 1) {
        const row = baseRow(i + 18, `C${pad((i % 15) + 1)}`, 10, 4 + (i % 5));
        row[4] = String(Math.max(1, Number(row[4]) + 10 + (i % 7)));
        row[5] = (Number(row[5]) + 4.5 + (i % 4) * 0.8).toFixed(1);
        row[6] = String((Number(row[6]) + 2 + i) % 5);
        test.push(row);
      }
    }

    if (name === "temporal") {
      for (let i = 0; i < 16; i += 1) {
        const row = baseRow(i + 22, `C${pad((i % 12) + 1)}`, 7, 1 + (i % 8));
        row[4] = String(Math.max(1, Number(row[4]) + 5 + (i % 6)));
        row[5] = (Number(row[5]) + 3.8).toFixed(1);
        test.push(row);
      }
    }

    if (name === "clean") {
      for (let i = 0; i < 16; i += 1) {
        test.push(baseRow(i + 60, `C${pad(i + 101)}`, 9, 3 + (i % 5)));
      }
    }

    return {
      train: rowsToCsv(HEADERS, train),
      test: rowsToCsv(HEADERS, test),
      trainName: `${name}-train.csv`,
      testName: `${name}-test.csv`
    };
  }

  function rowsToCsv(headers, rows) {
    const escape = (value) => {
      const text = String(value ?? "");
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    return [headers, ...rows].map((row) => row.map(escape).join(",")).join("\n");
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const input = String(text).replace(/^\uFEFF/, "");

    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      const next = input[i + 1];
      if (quoted) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i += 1;
        } else if (ch === '"') {
          quoted = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else if (ch !== "\r") {
        cell += ch;
      }
    }
    row.push(cell);
    rows.push(row);

    const cleaned = rows.filter((r) => r.some((v) => String(v).trim() !== ""));
    if (!cleaned.length) throw new Error("The CSV file is empty.");
    const headers = cleaned[0].map((h) => String(h).trim());
    const width = headers.length;
    const dataRows = cleaned.slice(1).filter((r) => r.length > 1 || String(r[0]).trim()).map((r) => {
      const copy = r.slice(0, width);
      while (copy.length < width) copy.push("");
      return copy;
    });
    if (!dataRows.length) throw new Error("The CSV has a header but no data rows.");
    return { headers, rows: dataRows };
  }

  function normalizeText(value) {
    return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function normalizeNumber(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const n = Number(String(value).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  }

  function parseTime(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const text = String(value).trim();
    const numeric = normalizeNumber(text);
    if (numeric !== null && /^-?\d+(\.\d+)?$/.test(text)) {
      const magnitude = Math.abs(numeric);
      if (/^\d{4}$/.test(text) && numeric >= 1900 && numeric <= 2100) return Date.UTC(numeric, 0, 1);
      if (numeric > 20000 && numeric < 80000) return Date.UTC(1899, 11, 30) + numeric * 86400000;
      if (magnitude >= 1e17) return numeric / 1e6;
      if (magnitude >= 1e14) return numeric / 1e3;
      if (magnitude >= 1e11) return numeric;
      if (magnitude >= 1e9) return numeric * 1000;
      return null;
    }
    const direct = Date.parse(text);
    return Number.isFinite(direct) ? direct : null;
  }

  function minMax(values) {
    let min = Infinity;
    let max = -Infinity;
    for (const value of values) {
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return { min, max };
  }

  function columnIndex(dataset, column) {
    return column ? dataset.headers.indexOf(column) : -1;
  }

  function cell(dataset, row, column) {
    const idx = columnIndex(dataset, column);
    return idx >= 0 ? row[idx] : "";
  }

  function inferType(values) {
    const present = values.filter((v) => String(v ?? "").trim() !== "");
    if (!present.length) return "categorical";
    const numericCount = present.filter((v) => normalizeNumber(v) !== null).length;
    if (numericCount / present.length >= 0.85) return "numeric";
    const timeCount = present.filter((v) => parseTime(v) !== null).length;
    if (timeCount / present.length >= 0.85) return "datetime";
    return "categorical";
  }

  function collectValues(dataset, column, limit = 1200) {
    const idx = columnIndex(dataset, column);
    if (idx < 0) return [];
    return dataset.rows.slice(0, limit).map((row) => row[idx]);
  }

  function detectRoles(headers) {
    const find = (regex) => headers.find((h) => regex.test(h)) || "";
    return {
      entity: find(/(^|_)(customer|user|entity|account|patient|student|group|subject|member)(_id|id)?($|_)|^id$/i),
      time: find(/date|time|timestamp|event_at|created|occurred/i),
      target: find(/target|label|outcome|churn|converted|default|fraud|survived|result/i)
    };
  }

  function exactText(value) {
    return String(value ?? "");
  }

  function uniqueKey(values, normalizer = normalizeText) {
    return values.map((v) => normalizer(v)).join("\u241f");
  }

  function rowKey(dataset, row, columns, normalizer = normalizeText) {
    return uniqueKey(columns.map((column) => cell(dataset, row, column)), normalizer);
  }

  function sampleRows(rows, max) {
    if (rows.length <= max) return rows.map((row, index) => ({ row, index }));
    const step = rows.length / max;
    return Array.from({ length: max }, (_, i) => {
      const index = Math.floor(i * step);
      return { row: rows[index], index };
    });
  }

  function getNumericStats(trainValues, testValues) {
    const nums = [...trainValues, ...testValues].map(normalizeNumber).filter((v) => v !== null);
    if (!nums.length) return { min: 0, max: 1, range: 1 };
    const { min, max } = minMax(nums);
    return { min, max, range: Math.max(max - min, 1e-9) };
  }

  function compareRows(trainRow, testRow, columns, typeMap, statsMap, trainData, testData, roles) {
    let total = 0;
    let weight = 0;
    let exactValues = 0;
    let compared = 0;

    for (const column of columns) {
      const a = cell(trainData, trainRow, column);
      const b = cell(testData, testRow, column);
      const aMissing = String(a ?? "").trim() === "";
      const bMissing = String(b ?? "").trim() === "";
      if (aMissing && bMissing) continue;
      compared += 1;
      let score = 0;
      if (aMissing !== bMissing) {
        score = 0;
      } else if (typeMap[column] === "numeric") {
        const av = normalizeNumber(a);
        const bv = normalizeNumber(b);
        if (av === null || bv === null) {
          score = normalizeText(a) === normalizeText(b) ? 1 : 0;
        } else {
          const stats = statsMap[column];
          score = Math.max(0, 1 - Math.abs(av - bv) / stats.range);
          if (score > 0.995) score = 1;
        }
      } else if (typeMap[column] === "datetime") {
        const av = parseTime(a);
        const bv = parseTime(b);
        if (av !== null && bv !== null) {
          const days = Math.abs(av - bv) / 86400000;
          score = Math.max(0, 1 - days / 30);
          if (days < 0.04) score = 1;
        } else {
          score = normalizeText(a) === normalizeText(b) ? 1 : 0;
        }
      } else {
        score = normalizeText(a) === normalizeText(b) ? 1 : 0;
      }
      exactValues += score === 1 ? 1 : 0;
      total += score;
      weight += 1;
    }

    const similarity = weight ? total / weight : 0;
    const sameEntity = roles.entity && exactText(cell(trainData, trainRow, roles.entity)) === exactText(cell(testData, testRow, roles.entity));
    return {
      similarity,
      compared,
      exactValues,
      sameEntity,
      trainEntity: roles.entity ? cell(trainData, trainRow, roles.entity) : "",
      testEntity: roles.entity ? cell(testData, testRow, roles.entity) : ""
    };
  }

  function pearson(xs, ys) {
    const pairs = xs.map((x, i) => [normalizeNumber(x), normalizeNumber(ys[i])]).filter(([a, b]) => a !== null && b !== null);
    if (pairs.length < 4) return 0;
    const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
    const my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (const [x, y] of pairs) {
      num += (x - mx) * (y - my);
      dx += (x - mx) ** 2;
      dy += (y - my) ** 2;
    }
    return dx && dy ? Math.abs(num / Math.sqrt(dx * dy)) : 0;
  }

  function correlationRatio(featureValues, targetValues) {
    const groups = new Map();
    featureValues.forEach((value, i) => {
      const target = normalizeNumber(targetValues[i]);
      if (target === null) return;
      const key = normalizeText(value);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(target);
    });
    if (groups.size < 2) return 0;
    const all = [...groups.values()].flat();
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    let between = 0;
    let total = 0;
    for (const values of groups.values()) {
      const gm = values.reduce((a, b) => a + b, 0) / values.length;
      between += values.length * (gm - mean) ** 2;
    }
    for (const value of all) total += (value - mean) ** 2;
    return total ? Math.sqrt(Math.max(0, between / total)) : 0;
  }

  function cramersV(featureValues, targetValues) {
    const rows = [...new Set(featureValues.map(normalizeText))];
    const cols = [...new Set(targetValues.map(normalizeText))];
    if (rows.length < 2 || cols.length < 2) return 0;
    const table = new Map();
    let n = 0;
    featureValues.forEach((value, i) => {
      const key = `${normalizeText(value)}\u241f${normalizeText(targetValues[i])}`;
      table.set(key, (table.get(key) || 0) + 1);
      n += 1;
    });
    if (!n) return 0;
    const rowTotals = new Map(rows.map((r) => [r, 0]));
    const colTotals = new Map(cols.map((c) => [c, 0]));
    for (const [key, count] of table) {
      const [r, c] = key.split("\u241f");
      rowTotals.set(r, (rowTotals.get(r) || 0) + count);
      colTotals.set(c, (colTotals.get(c) || 0) + count);
    }
    let chi = 0;
    for (const r of rows) {
      for (const c of cols) {
        const observed = table.get(`${r}\u241f${c}`) || 0;
        const expected = ((rowTotals.get(r) || 0) * (colTotals.get(c) || 0)) / n;
        if (expected) chi += (observed - expected) ** 2 / expected;
      }
    }
    return Math.sqrt((chi / n) / Math.max(1, Math.min(rows.length - 1, cols.length - 1)));
  }

  function targetAssociations(trainData, commonColumns, roles) {
    if (!roles.target) return [];
    const targetValues = collectValues(trainData, roles.target);
    const targetType = inferType(targetValues);
    const numericTargetValues = targetType === "datetime" ? targetValues.map(parseTime) : targetValues;
    const continuousTarget = targetType === "numeric" || targetType === "datetime";
    const results = [];
    for (const column of commonColumns) {
      if ([roles.target, roles.entity, roles.time].includes(column)) continue;
      const featureValues = collectValues(trainData, column);
      const featureType = inferType(featureValues);
      let value = 0;
      if (featureType === "numeric" && continuousTarget) value = pearson(featureValues, numericTargetValues);
      else if (featureType === "numeric" && !continuousTarget) value = correlationRatio(targetValues, featureValues);
      else if (featureType !== "numeric" && continuousTarget) value = correlationRatio(featureValues, numericTargetValues);
      else value = cramersV(featureValues, targetValues);
      if (Number.isFinite(value) && value > 0.15) {
        results.push({ column, value: Math.min(1, value), type: featureType });
      }
    }
    return results.sort((a, b) => b.value - a.value).slice(0, 5);
  }

  function temporalSummary(trainData, testData, roles) {
    if (!roles.time) return { available: false };
    const trainTimes = trainData.rows.map((row) => parseTime(cell(trainData, row, roles.time))).filter((v) => v !== null);
    const testTimes = testData.rows.map((row) => parseTime(cell(testData, row, roles.time))).filter((v) => v !== null);
    if (!trainTimes.length || !testTimes.length) return { available: false };
    const trainBounds = minMax(trainTimes);
    const testBounds = minMax(testTimes);
    const summary = {
      available: true,
      trainMin: trainBounds.min,
      trainMax: trainBounds.max,
      testMin: testBounds.min,
      testMax: testBounds.max,
      sharedEntities: [],
      orderedEntities: 0,
      reverseEntities: 0,
      interleavedEntities: 0,
      unknownEntities: 0
    };
    summary.globalOverlap = Math.min(summary.trainMax, summary.testMax) - Math.max(summary.trainMin, summary.testMin);
    summary.strictlyOrdered = summary.trainMax < summary.testMin;
    summary.reverseOrdered = summary.testMax < summary.trainMin;

    if (roles.entity) {
      const trainByEntity = new Map();
      const testByEntity = new Map();
      const add = (map, dataset) => {
        dataset.rows.forEach((row) => {
          const key = exactText(cell(dataset, row, roles.entity));
          if (!key.trim()) return;
          if (!map.has(key)) map.set(key, { times: [], missingRows: 0, totalRows: 0 });
          const entry = map.get(key);
          const time = parseTime(cell(dataset, row, roles.time));
          entry.totalRows += 1;
          if (time === null) entry.missingRows += 1;
          else entry.times.push(time);
        });
      };
      add(trainByEntity, trainData);
      add(testByEntity, testData);
      for (const [entity, trainEntry] of trainByEntity) {
        if (!testByEntity.has(entity)) continue;
        const testEntry = testByEntity.get(entity);
        let kind = "unknown";
        let trainMin = null;
        let trainMax = null;
        let testMin = null;
        let testMax = null;
        if (trainEntry.times.length && testEntry.times.length && !trainEntry.missingRows && !testEntry.missingRows) {
          const trainBounds = minMax(trainEntry.times);
          const testBounds = minMax(testEntry.times);
          trainMin = trainBounds.min;
          trainMax = trainBounds.max;
          testMin = testBounds.min;
          testMax = testBounds.max;
          kind = "ordered";
          if (testMax < trainMin) kind = "reverse";
          else if (!(trainMax < testMin)) kind = "interleaved";
        }
        summary.sharedEntities.push({ entity, trainMin, trainMax, testMin, testMax, kind });
        if (kind === "ordered") summary.orderedEntities += 1;
        if (kind === "reverse") summary.reverseEntities += 1;
        if (kind === "interleaved") summary.interleavedEntities += 1;
        if (kind === "unknown") summary.unknownEntities += 1;
      }
    }
    return summary;
  }

  function analyze(trainData, testData, roles) {
    const commonColumns = trainData.headers.filter((h) => testData.headers.includes(h));
    const missingInTest = trainData.headers.filter((h) => !testData.headers.includes(h));
    const missingInTrain = testData.headers.filter((h) => !trainData.headers.includes(h));
    const trainSample = sampleRows(trainData.rows, 500);
    const testSample = sampleRows(testData.rows, 500);

    const schemasMatch = missingInTest.length === 0 && missingInTrain.length === 0;
    const exactColumns = schemasMatch ? commonColumns : [];
    const nonRoleColumns = (dataset) => dataset.headers.filter((c) => ![roles.target, roles.entity, roles.time].includes(c));
    const trainFeatureNames = nonRoleColumns(trainData);
    const testFeatureNames = nonRoleColumns(testData);
    const featureSchemasMatch = trainFeatureNames.length > 0 && trainFeatureNames.length === testFeatureNames.length && trainFeatureNames.every((c) => testFeatureNames.includes(c));
    const featureColumns = featureSchemasMatch ? trainFeatureNames : [];
    const similarityColumns = commonColumns.filter((c) => ![roles.target, roles.entity, roles.time].includes(c));
    const comparableFeatureKey = (dataset, row) => {
      if (!featureColumns.length) return "";
      const hasEvidence = featureColumns.some((column) => exactText(cell(dataset, row, column)).trim() !== "");
      return hasEvidence ? rowKey(dataset, row, featureColumns, exactText) : "";
    };

    const trainExact = new Map();
    const testExact = new Map();
    const trainFeature = new Map();
    const testFeature = new Map();

    trainData.rows.forEach((row) => {
      const exact = exactColumns.length ? rowKey(trainData, row, exactColumns, exactText) : "";
      const feature = comparableFeatureKey(trainData, row);
      trainExact.set(exact, (trainExact.get(exact) || 0) + 1);
      if (feature) trainFeature.set(feature, (trainFeature.get(feature) || 0) + 1);
    });
    testData.rows.forEach((row) => {
      const exact = exactColumns.length ? rowKey(testData, row, exactColumns, exactText) : "";
      const feature = comparableFeatureKey(testData, row);
      testExact.set(exact, (testExact.get(exact) || 0) + 1);
      if (feature) testFeature.set(feature, (testFeature.get(feature) || 0) + 1);
    });

    let exactRows = 0;
    let exactUnique = 0;
    if (exactColumns.length) {
      for (const [key, count] of testExact) {
        if (trainExact.has(key)) {
          exactRows += count;
          exactUnique += 1;
        }
      }
    }
    let exactFeatureRows = 0;
    for (const row of testData.rows) {
      const exact = exactColumns.length ? rowKey(testData, row, exactColumns, exactText) : "";
      const feature = comparableFeatureKey(testData, row);
      if (exact && feature && trainExact.has(exact)) exactFeatureRows += 1;
    }
    let featureRows = 0;
    let featureUnique = 0;
    if (featureColumns.length) {
      for (const [key, count] of testFeature) {
        if (trainFeature.has(key)) {
          featureRows += count;
          featureUnique += 1;
        }
      }
    }

    const typeMap = {};
    const statsMap = {};
    for (const column of similarityColumns) {
      const trainValues = collectValues(trainData, column);
      const testValues = collectValues(testData, column);
      typeMap[column] = inferType([...trainValues, ...testValues]);
      if (typeMap[column] === "numeric") statsMap[column] = getNumericStats(trainValues, testValues);
    }

    const pairMap = new Map();
    let highSimilarityRows = new Set();
    for (const testItem of testSample) {
      let best = null;
      for (const trainItem of trainSample) {
        const result = compareRows(trainItem.row, testItem.row, similarityColumns, typeMap, statsMap, trainData, testData, roles);
        if (!best || result.similarity > best.similarity) {
          best = { ...result, trainIndex: trainItem.index, testIndex: testItem.index };
        }
      }
      if (best) {
        pairMap.set(testItem.index, best);
        if (best.similarity >= 0.9) highSimilarityRows.add(testItem.index);
      }
    }
    const pairs = [...pairMap.values()].sort((a, b) => b.similarity - a.similarity);

    const entity = { available: Boolean(roles.entity), sharedCount: 0, testRowsWithSharedEntity: 0, trainUnique: 0, testUnique: 0 };
    if (roles.entity) {
      const trainEntities = new Set(trainData.rows.map((row) => exactText(cell(trainData, row, roles.entity))).filter((value) => value.trim()));
      const testEntities = new Set(testData.rows.map((row) => exactText(cell(testData, row, roles.entity))).filter((value) => value.trim()));
      const shared = [...testEntities].filter((x) => trainEntities.has(x));
      entity.sharedCount = shared.length;
      entity.trainUnique = trainEntities.size;
      entity.testUnique = testEntities.size;
      entity.testRowsWithSharedEntity = testData.rows.filter((row) => trainEntities.has(exactText(cell(testData, row, roles.entity)))).length;
    }

    const time = temporalSummary(trainData, testData, roles);
    const targetProxy = targetAssociations(trainData, commonColumns, roles);

    const exactRatio = exactRows / testData.rows.length;
    const featureRatio = featureRows / testData.rows.length;
    const nearRatio = highSimilarityRows.size / testSample.length;
    const entityRatio = entity.available && entity.testUnique ? entity.sharedCount / entity.testUnique : 0;
    const entityRowRatio = entity.available ? entity.testRowsWithSharedEntity / testData.rows.length : 0;
    const interleavedRatio = time.sharedEntities?.length ? time.interleavedEntities / time.sharedEntities.length : 0;
    const orderedRatio = time.sharedEntities?.length ? time.orderedEntities / time.sharedEntities.length : 0;
    const reverseRatio = time.sharedEntities?.length ? time.reverseEntities / time.sharedEntities.length : 0;
    const unknownEntityRatio = time.sharedEntities?.length ? time.unknownEntities / time.sharedEntities.length : 0;

    const exactPenalty = Math.min(38, exactRatio * 180);
    const exactFeatureRatio = exactFeatureRows / testData.rows.length;
    const extraFeatureRatio = Math.max(0, featureRatio - exactFeatureRatio);
    const featurePenalty = Math.min(18, extraFeatureRatio * 100);
    const nearPenalty = Math.min(20, nearRatio * 80);
    let entityPenalty = 0;
    if (entity.available) {
      if (!time.available) entityPenalty = Math.min(22, entityRowRatio * 22);
      else entityPenalty = Math.min(24, interleavedRatio * entityRowRatio * 32 + reverseRatio * entityRowRatio * 30 + unknownEntityRatio * entityRowRatio * 26 + Math.max(0, entityRowRatio - 0.5) * 5);
    }
    let timePenalty = 0;
    if (time.available) {
      if (time.reverseOrdered) timePenalty += 18;
      else if (!time.strictlyOrdered && time.globalOverlap > 0) timePenalty += Math.min(10, (time.globalOverlap / Math.max(1, time.trainMax - time.trainMin)) * 20);
      if (reverseRatio > 0) timePenalty += reverseRatio * 12;
      if (unknownEntityRatio > 0) timePenalty += unknownEntityRatio * 10;
    }
    const maxAssociation = targetProxy[0]?.value || 0;
    const targetPenalty = maxAssociation >= 0.97 ? 18 : maxAssociation >= 0.9 ? 10 : maxAssociation >= 0.8 ? 5 : 0;

    const score = Math.max(0, Math.min(100, Math.round(100 - exactPenalty - featurePenalty - nearPenalty - entityPenalty - timePenalty - targetPenalty)));

    let level = "safe";
    let riskLabel = "Strong independence";
    let verdictTitle = "No strong leakage evidence was detected.";
    let verdictSummary = "The checked rows do not show meaningful train/test contamination. Keep the split policy documented and rerun this check whenever the data pipeline changes.";

    if (score < 65) {
      level = "danger";
      riskLabel = "High contamination risk";
      verdictTitle = "The test set is not independent enough to trust.";
      verdictSummary = "Copied, near-copied, or timeline-entangled observations appear across the split. Evaluation metrics are likely optimistic until the split is rebuilt.";
    } else if (score < 85) {
      level = "warn";
      riskLabel = "Needs split-policy review";
      verdictTitle = "Some evidence needs human review before trusting the score.";
      verdictSummary = "The guard found overlap or highly similar observations, but the evidence is not enough to call every repetition contamination. Check the entity and timestamp policy.";
    }

    const mostlyOrdered = entity.available && entity.sharedCount > 0 && orderedRatio >= 0.75 && unknownEntityRatio === 0 && time.strictlyOrdered;
    if (mostlyOrdered && exactRatio < 0.02 && nearRatio < 0.1 && score >= 75) {
      level = score >= 85 ? "safe" : "warn";
      riskLabel = "Legitimate repetition likely";
      verdictTitle = "Repeated entities appear separated by time, not copied.";
      verdictSummary = "The same entities occur on both sides, but their train observations end before the test observations begin. That can be legitimate temporal repetition rather than contamination.";
    }

    return {
      score,
      level,
      riskLabel,
      verdictTitle,
      verdictSummary,
      rows: { train: trainData.rows.length, test: testData.rows.length, trainSampled: trainSample.length, testSampled: testSample.length },
      columns: { common: commonColumns, missingInTest, missingInTrain, similarity: similarityColumns },
      exact: { rows: exactRows, unique: exactUnique, ratio: exactRatio },
      feature: { rows: featureRows, unique: featureUnique, ratio: featureRatio },
      near: { rows: highSimilarityRows.size, ratio: nearRatio, pairs },
      entity: { ...entity, ratio: entityRatio, rowRatio: entityRowRatio },
      time: { ...time, orderedRatio, interleavedRatio, reverseRatio, unknownEntityRatio },
      targetProxy,
      maxAssociation,
      penalties: { exactPenalty, featurePenalty, nearPenalty, entityPenalty, timePenalty, targetPenalty }
    };
  }

  function formatPercent(value, digits = 0) {
    return `${(value * 100).toFixed(digits)}%`;
  }

  function fmtDate(ms) {
    if (!Number.isFinite(ms)) return "n/a";
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? "n/a" : date.toISOString().slice(0, 10);
  }

  function setStatus(message = "") {
    $("#statusMessage").textContent = message;
  }

  function updateUploadLabels() {
    if (state.train) {
      $("#trainName").textContent = state.train.name;
      $("#trainStats").textContent = `${state.train.rows.length} rows · ${state.train.headers.length} columns`;
    }
    if (state.test) {
      $("#testName").textContent = state.test.name;
      $("#testStats").textContent = `${state.test.rows.length} rows · ${state.test.headers.length} columns`;
    }
  }

  function populateSelects() {
    if (!state.train || !state.test) return;
    const headers = [...new Set([...state.train.headers, ...state.test.headers])];
    const detected = detectRoles(headers);
    const mapping = {
      entity: detected.entity,
      time: detected.time,
      target: detected.target
    };
    for (const [id, selected] of [["entitySelect", mapping.entity], ["timeSelect", mapping.time], ["targetSelect", mapping.target]]) {
      const select = $(`#${id}`);
      select.innerHTML = `<option value="">None</option>${headers.map((h) => `<option value="${escapeHtml(h)}">${escapeHtml(h)}</option>`).join("")}`;
      select.value = headers.includes(selected) ? selected : "";
    }
  }

  function currentRoles() {
    return {
      entity: $("#entitySelect").value,
      time: $("#timeSelect").value,
      target: $("#targetSelect").value
    };
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }

  function metricCard(label, value, detail, level = "safe") {
    const safeLevel = ["safe", "warn", "danger"].includes(level) ? level : "safe";
    return `<div class="metric-card ${safeLevel}"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong><span>${escapeHtml(detail)}</span></div>`;
  }

  function levelForRatio(ratio, warn = 0.02, danger = 0.1) {
    if (ratio >= danger) return "danger";
    if (ratio >= warn) return "warn";
    return "safe";
  }

  function renderAnalysis(analysis) {
    state.analysis = analysis;
    $("#results").classList.remove("hidden-lite");
    $("#scoreValue").textContent = analysis.score;
    $("#heroScore").textContent = analysis.score;
    $("#miniExact").textContent = analysis.exact.rows;
    $("#miniEntities").textContent = analysis.entity.sharedCount;
    $("#miniTimeline").textContent = (analysis.time.interleavedEntities || 0) + (analysis.time.reverseEntities || 0) + (analysis.time.unknownEntities || 0);
    const gauge = $("#gauge");
    gauge.style.setProperty("--score", analysis.score);
    gauge.style.setProperty("--gauge-color", analysis.level === "danger" ? "var(--danger)" : analysis.level === "warn" ? "var(--amber)" : "var(--safe)");
    $("#riskLabel").textContent = analysis.riskLabel;
    $("#verdictTitle").textContent = analysis.verdictTitle;
    $("#verdictSummary").textContent = analysis.verdictSummary;

    const chips = [];
    if (analysis.exact.rows) chips.push(["danger", `${analysis.exact.rows} exact copied rows`]);
    if (analysis.near.rows) chips.push([analysis.near.ratio > 0.15 ? "danger" : "warn", `${analysis.near.rows} near-duplicate test rows`]);
    if (analysis.entity.sharedCount) chips.push([analysis.time.interleavedEntities ? "warn" : "safe", `${analysis.entity.sharedCount}/${analysis.entity.testUnique} test entities also in train`]);
    if (analysis.time.available) chips.push([analysis.time.strictlyOrdered ? "safe" : "warn", analysis.time.strictlyOrdered ? "strict time ordering" : "timeline windows overlap"]);
    if (analysis.maxAssociation >= 0.9) chips.push(["warn", `target association up to ${formatPercent(analysis.maxAssociation)}`]);
    if (!chips.length) chips.push(["safe", "no major leakage signal"]);
    $("#verdictChips").innerHTML = chips.map(([level, text]) => `<span class="chip ${level}">${escapeHtml(text)}</span>`).join("");

    const timeLevel = !analysis.time.available ? "warn" : analysis.time.strictlyOrdered && !analysis.time.unknownEntities ? "safe" : "warn";
    const entityLevel = !analysis.entity.available ? "warn" : analysis.time.interleavedEntities ? "danger" : analysis.entity.rowRatio > 0.5 || analysis.time.unknownEntities ? "warn" : "safe";
    $("#metricGrid").innerHTML = [
      metricCard("Exact overlap", analysis.exact.rows, `${formatPercent(analysis.exact.ratio, 1)} of test rows`, levelForRatio(analysis.exact.ratio, 0.01, 0.05)),
      metricCard("Near duplicates", analysis.near.rows, `${formatPercent(analysis.near.ratio, 1)} of sampled test rows`, levelForRatio(analysis.near.ratio, 0.05, 0.18)),
      metricCard("Shared entities", analysis.entity.available ? `${analysis.entity.sharedCount}/${analysis.entity.testUnique}` : "not set", analysis.entity.available ? `${formatPercent(analysis.entity.rowRatio)} of test rows` : "choose an entity column", entityLevel),
      metricCard("Timeline", analysis.time.available ? (analysis.time.strictlyOrdered ? "ordered" : "overlap") : "not set", analysis.time.available ? `${fmtDate(analysis.time.trainMin)} → ${fmtDate(analysis.time.testMax)}` : "choose a timestamp column", timeLevel),
      metricCard("Target proxy", analysis.targetProxy.length ? formatPercent(analysis.maxAssociation) : "none", analysis.targetProxy.length ? `${analysis.targetProxy[0].column} is strongest` : "no strong column found", analysis.maxAssociation >= 0.9 ? "warn" : "safe")
    ].join("");

    renderPairs(analysis);
    renderTimeline(analysis);
    renderEvidence(analysis);
    renderRecommendations(analysis);
  }

  function renderPairs(analysis) {
    const top = analysis.near.pairs.slice(0, 6);
    if (!top.length) {
      $("#pairTable").innerHTML = `<tr><td colspan="4" class="empty-state">No row pairs could be compared. Check that train and test share feature columns.</td></tr>`;
      return;
    }
    $("#pairTable").innerHTML = top.map((pair) => {
      const evidence = [];
      if (pair.sameEntity) evidence.push(`same entity: ${pair.trainEntity}`);
      if (pair.similarity >= 0.99) evidence.push("virtually identical features");
      else if (pair.similarity >= 0.9) evidence.push("very close feature values");
      else evidence.push("closest available pair");
      evidence.push(`${pair.exactValues}/${pair.compared} exact values`);
      return `<tr>
        <td>#${pair.trainIndex + 2}</td>
        <td>#${pair.testIndex + 2}</td>
        <td><span class="similarity-pill">${formatPercent(pair.similarity)}</span></td>
        <td><span class="pair-evidence">${escapeHtml(evidence.join(" · "))}</span></td>
      </tr>`;
    }).join("");
  }

  function renderTimeline(analysis) {
    const visual = $("#timelineVisual");
    const copy = $("#timelineCopy");
    if (!analysis.time.available) {
      visual.innerHTML = `<div class="empty-state">No timestamp column selected. Timeline evidence is unavailable.</div>`;
      copy.innerHTML = "";
      return;
    }
    const { trainMin, trainMax, testMin, testMax } = analysis.time;
    const min = Math.min(trainMin, testMin);
    const max = Math.max(trainMax, testMax);
    const span = Math.max(1, max - min);
    const pos = (value) => `${((value - min) / span) * 100}%`;
    const width = (a, b) => `${Math.max(1.5, ((b - a) / span) * 100)}%`;
    const overlapStart = Math.max(trainMin, testMin);
    const overlapEnd = Math.min(trainMax, testMax);
    visual.innerHTML = `
      <div class="timeline-track" aria-hidden="true">
        <span class="timeline-segment train" style="left:${pos(trainMin)};width:${width(trainMin, trainMax)}"></span>
        <span class="timeline-segment test" style="left:${pos(testMin)};width:${width(testMin, testMax)}"></span>
        ${overlapEnd > overlapStart ? `<span class="timeline-segment overlap" style="left:${pos(overlapStart)};width:${width(overlapStart, overlapEnd)}"></span>` : ""}
      </div>
      <div class="timeline-labels"><span>${fmtDate(min)}</span><span>${fmtDate(max)}</span></div>
    `;

    const pieces = [];
    pieces.push(`<div><b>Train window:</b> ${fmtDate(trainMin)} to ${fmtDate(trainMax)}</div>`);
    pieces.push(`<div><b>Test window:</b> ${fmtDate(testMin)} to ${fmtDate(testMax)}</div>`);
    if (analysis.time.strictlyOrdered) pieces.push(`<div><b>Ordering:</b> all train timestamps end before the test window starts.</div>`);
    else if (analysis.time.reverseOrdered) pieces.push(`<div><b>Ordering:</b> the test window ends before train begins, which reverses the expected direction.</div>`);
    else pieces.push(`<div><b>Ordering:</b> the train and test windows overlap, so time alone does not prove independence.</div>`);
    if (analysis.time.sharedEntities?.length) {
      pieces.push(`<div><b>Repeated entities:</b> ${analysis.time.orderedEntities} ordered, ${analysis.time.interleavedEntities} interleaved, ${analysis.time.reverseEntities} reversed, ${analysis.time.unknownEntities || 0} unverified.</div>`);
    }
    copy.innerHTML = pieces.join("");
  }

  function evidenceItem(level, title, body) {
    return `<div class="evidence-item ${level}"><span class="evidence-dot"></span><div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p></div></div>`;
  }

  function renderEvidence(analysis) {
    const items = [];
    if (analysis.exact.rows) {
      items.push(evidenceItem("danger", "Exact rows cross the split", `${analysis.exact.rows} test rows exactly match train rows. This is direct contamination because the model can memorize the evaluation answer.`));
    } else {
      items.push(evidenceItem("safe", "No exact copied rows", "No complete train row appears verbatim in the test file."));
    }

    if (analysis.near.rows) {
      items.push(evidenceItem(analysis.near.ratio > 0.18 ? "danger" : "warn", "Near-duplicate measurements", `${analysis.near.rows} sampled test rows have a train row at 90% similarity or higher. Inspect the closest pairs before using the score.`));
    } else {
      items.push(evidenceItem("safe", "No strong near-duplicates", "The closest train/test pairs are not similar enough to suggest copied measurements."));
    }

    if (analysis.entity.available) {
      if (analysis.time.available && analysis.time.sharedEntities?.length) {
        const tone = analysis.time.interleavedEntities || analysis.time.unknownEntities ? "warn" : "safe";
        items.push(evidenceItem(tone, "Entity repetition is interpreted by time", `${analysis.entity.sharedCount} entities appear on both sides: ${analysis.time.orderedEntities} ordered, ${analysis.time.interleavedEntities} interleaved, ${analysis.time.reverseEntities} reversed, ${analysis.time.unknownEntities || 0} unverified. Ordered repetition can be legitimate; interleaving or missing timestamps are risky.`));
      } else if (analysis.entity.sharedCount) {
        items.push(evidenceItem("warn", "Entities overlap without timeline evidence", `${analysis.entity.sharedCount} of ${analysis.entity.testUnique} test entities also appear in train. Add a timestamp or use a group-aware split before deciding whether this is legitimate.`));
      } else {
        items.push(evidenceItem("safe", "Entities are disjoint", "No test entity appears in the train file for the selected entity column."));
      }
    } else {
      items.push(evidenceItem("warn", "No entity column selected", "The checker cannot distinguish legitimate repeated people, customers, or accounts from group leakage."));
    }

    if (analysis.time.available) {
      if (analysis.time.strictlyOrdered && !analysis.time.unknownEntities) items.push(evidenceItem("safe", "Time ordering is strict", "The full train window ends before the test window starts."));
      else if (analysis.time.unknownEntities) items.push(evidenceItem("warn", "Some repeated entities cannot be time-checked", `${analysis.time.unknownEntities} shared entities have missing or unreadable timestamps. They are not counted as legitimate repetition.`));
      else items.push(evidenceItem("warn", "Timeline is not a clean forward split", "Train and test timestamps overlap or run in the wrong direction. A random row split over time-dependent events can leak future or repeated context."));
    }

    if (analysis.targetProxy.length) {
      const top = analysis.targetProxy[0];
      const tone = top.value >= 0.9 ? "warn" : "safe";
      items.push(evidenceItem(tone, "Strongest target association", `${top.column} has about ${formatPercent(top.value)} association with the target in train. Very high values can indicate a post-outcome proxy and deserve feature review.`));
    }

    if (analysis.columns.missingInTest.length || analysis.columns.missingInTrain.length) {
      items.push(evidenceItem("warn", "Column mismatch", `${analysis.columns.missingInTest.length} train columns are absent in test and ${analysis.columns.missingInTrain.length} test columns are absent in train. Only shared columns were compared.`));
    }

    $("#evidenceList").innerHTML = items.join("");
  }

  function renderRecommendations(analysis) {
    const recs = [];
    if (analysis.exact.rows || analysis.near.ratio >= 0.15) {
      recs.push("Remove copied and near-copied measurements, then rebuild the split at the measurement or event level before retraining.");
    } else if (analysis.near.rows) {
      recs.push("Inspect the closest row pairs before changing the split; a small number of similar rows can be natural repetition rather than contamination.");
    }
    if (analysis.entity.available && analysis.entity.sharedCount) {
      if (analysis.time.interleavedEntities || !analysis.time.available) {
        recs.push("Use a group-aware split such as GroupKFold when one entity must appear only on one side.");
      }
      if (analysis.time.available && analysis.time.orderedEntities) {
        recs.push("If repeated entities are expected, document the cutoff rule: every train observation for an entity must predate its first test observation.");
      }
    }
    if (analysis.time.available && !analysis.time.strictlyOrdered) {
      recs.push("Rebuild the split with an explicit timestamp cutoff and verify that no entity timeline crosses it unintentionally.");
    }
    if (!analysis.time.available) {
      recs.push("Select a timestamp column when events have time order; without it, repeated entities cannot be separated into legitimate repetition and contamination.");
    }
    if (analysis.maxAssociation >= 0.9) {
      recs.push(`Audit ${analysis.targetProxy[0].column}: confirm it is available before prediction time and is not derived from the outcome.`);
    }
    if (!recs.length) {
      recs.push("Keep this report with the experiment record and rerun the check whenever data collection or splitting changes.");
      recs.push("Add the split policy to the model card: entity rule, time cutoff, target column, and excluded identifiers.");
    }
    recs.push("Compare the cleaned validation score with the original score; a large drop is evidence that leakage inflated the original evaluation.");
    $("#recommendations").innerHTML = recs.slice(0, 6).map((r) => `<li>${escapeHtml(r)}</li>`).join("");
  }

  function runAnalysis() {
    if (!state.train || !state.test) return;
    try {
      const analysis = analyze(state.train, state.test, currentRoles());
      renderAnalysis(analysis);
      setStatus(`Analyzed ${analysis.rows.train + analysis.rows.test} rows locally in your browser.`);
    } catch (error) {
      console.error(error);
      setStatus(error.message || "Analysis failed. Check the CSV structure.");
    }
  }

  function loadScenario(name) {
    state.scenario = name;
    const data = scenarioData(name);
    const trainParsed = parseCsv(data.train);
    const testParsed = parseCsv(data.test);
    state.train = { ...trainParsed, name: data.trainName };
    state.test = { ...testParsed, name: data.testName };
    $$(".scenario-button").forEach((button) => button.classList.toggle("active", button.dataset.scenario === name));
    updateUploadLabels();
    populateSelects();
    runAnalysis();
  }

  async function handleFile(file, kind) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCsv(text);
      state[kind] = { ...parsed, name: file.name };
      $$(".scenario-button").forEach((button) => button.classList.remove("active"));
      updateUploadLabels();
      populateSelects();
      runAnalysis();
    } catch (error) {
      setStatus(`${kind === "train" ? "Train" : "Test"} CSV: ${error.message}`);
    }
  }

  function bindEvents() {
    $$(".scenario-button").forEach((button) => {
      button.addEventListener("click", () => loadScenario(button.dataset.scenario));
    });
    $("#trainFile").addEventListener("change", (event) => handleFile(event.target.files[0], "train"));
    $("#testFile").addEventListener("change", (event) => handleFile(event.target.files[0], "test"));
    $("#mappingForm").addEventListener("submit", (event) => {
      event.preventDefault();
      runAnalysis();
    });
    ["entitySelect", "timeSelect", "targetSelect"].forEach((id) => {
      $(`#${id}`).addEventListener("change", runAnalysis);
    });
  }

  window.DataLeakageGuard = {
    analyze,
    parseCsv,
    parseTime,
    scenarioData,
    targetAssociations,
    getState: () => state
  };

  bindEvents();
  const validScenarios = ["copy", "entity", "ordered", "temporal", "clean"];
  const requestedScenario = typeof URLSearchParams !== "undefined" && window.location
    ? new URLSearchParams(window.location.search).get("scenario")
    : null;
  loadScenario(validScenarios.includes(requestedScenario) ? requestedScenario : "copy");
})();
