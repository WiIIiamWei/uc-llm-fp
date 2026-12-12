/**
 * Pure client-side LLM Numerical Distribution Fingerprint & Data-Field Detector
 * Exact JavaScript counterpart to `project-dubias/src/04_export_web_bank.py`.
 */

const VALUE_MIN = 1;
const VALUE_MAX = 355;
const DIM = 355;
const ALPHA = 0.5;

export function parseNumbers(text) {
  if (!text) return [];
  const runs = [];
  let cur = [];
  let prevEnd = 0;
  const str = String(text);
  for (const m of str.matchAll(/\d+/g)) {
    const sep = str.slice(prevEnd, m.index);
    const val = Number(m[0]);
    if (cur.length && /[A-Za-z\u4e00-\u9fff]/.test(sep)) {
      runs.push(cur);
      cur = [];
    }
    if (val >= VALUE_MIN && val <= VALUE_MAX) {
      cur.push(val);
    }
    prevEnd = m.index + m[0].length;
  }
  if (cur.length) runs.push(cur);
  if (!runs.length) return [];
  return runs.reduce((best, r) => (r.length > best.length ? r : best), []);
}

export function backwardCloudPos(arr) {
  const n = arr.length;
  if (n < 2) return { ex: n ? arr[0] : 0, en: 1e-6, he: 0, cd: 0, fogged: false };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += arr[i];
  const ex = sum / n;
  let mad = 0;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = arr[i] - ex;
    mad += Math.abs(d);
    sq += d * d;
  }
  mad /= n;
  const en = Math.sqrt(Math.PI / 2) * mad;
  const s2 = sq / (n - 1);
  const diff = s2 - en * en;
  const he = diff > 0 ? Math.sqrt(diff) : 0;
  const cd = (3 * he) / Math.max(en, 1e-8);
  return { ex, en, he, cd, fogged: cd >= 1.0 };
}

export function backwardCloudAbs(arr) {
  const n = arr.length;
  if (n < 2) return { ex: n ? arr[0] : 0, en: 1e-6, he: 0, cd: 0, fogged: false };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += arr[i];
  const ex = sum / n;
  let mad = 0;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = arr[i] - ex;
    mad += Math.abs(d);
    sq += d * d;
  }
  mad /= n;
  const en = Math.sqrt(Math.PI / 2) * mad;
  const s2 = sq / (n - 1);
  const he = Math.sqrt(Math.abs(s2 - en * en));
  const cd = (3 * he) / Math.max(en, 1e-8);
  return { ex, en, he, cd, fogged: cd >= 1.0 };
}

function splitArray(arr, k) {
  const n = arr.length;
  const base = Math.floor(n / k);
  const rem = n % k;
  const out = [];
  let start = 0;
  for (let i = 0; i < k; i++) {
    const sz = base + (i < rem ? 1 : 0);
    out.push(arr.slice(start, start + sz));
    start += sz;
  }
  return out;
}

function hellingerHist(nums) {
  const counts = new Float64Array(DIM);
  for (let i = 0; i < nums.length; i++) {
    counts[nums[i] - 1] += 1;
  }
  const total = nums.length + ALPHA * DIM;
  const out = new Float64Array(DIM);
  for (let i = 0; i < DIM; i++) {
    out[i] = Math.sqrt((counts[i] + ALPHA) / total);
  }
  return out;
}

function orderedBlockFeature(nums) {
  const pieces = [];
  const chunks = splitArray(nums, 4);
  for (const ch of chunks) {
    const bins = new Float64Array(16).fill(0.5);
    for (let i = 0; i < ch.length; i++) {
      const b = Math.min(15, Math.floor(((ch[i] - 1) * 16) / DIM));
      bins[b] += 1.0;
    }
    let sum = 0;
    for (let i = 0; i < 16; i++) sum += bins[i];
    for (let i = 0; i < 16; i++) pieces.push(Math.sqrt(bins[i] / sum));
  }
  const lastD = new Float64Array(10).fill(0.5);
  for (let i = 0; i < nums.length; i++) {
    lastD[nums[i] % 10] += 1.0;
  }
  let lsum = 0;
  for (let i = 0; i < 10; i++) lsum += lastD[i];
  for (let i = 0; i < 10; i++) pieces.push(Math.sqrt(lastD[i] / lsum));
  return Float64Array.from(pieces);
}

function sequenceDynamicsFeature(nums) {
  const n = nums.length;
  if (n < 10) return new Float64Array(24);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += nums[i];
  mean /= n;
  const centered = new Float64Array(n);
  let denom = 1e-12;
  for (let i = 0; i < n; i++) {
    centered[i] = nums[i] - mean;
    denom += centered[i] * centered[i];
  }
  const feats = [];
  for (const lag of [1, 2, 3, 4]) {
    let dot = 0;
    const m = n - lag;
    const diffs = new Float64Array(m);
    let dSum = 0;
    let closeCnt = 0;
    let eqCnt = 0;
    for (let i = 0; i < m; i++) {
      dot += centered[i] * centered[i + lag];
      const df = Math.abs(nums[i + lag] - nums[i]);
      diffs[i] = df;
      dSum += df;
      if (df <= 20) closeCnt++;
      if (df === 0) eqCnt++;
    }
    const dMean = dSum / m;
    let dVar = 0;
    for (let i = 0; i < m; i++) {
      const dd = diffs[i] - dMean;
      dVar += dd * dd;
    }
    const dStd = Math.sqrt(dVar / m);
    feats.push(dot / denom, dMean / 355.0, dStd / 355.0, closeCnt / m, eqCnt / m);
  }
  let rev = 0;
  for (let i = 0; i < n - 2; i++) {
    if ((nums[i + 1] - nums[i]) * (nums[i + 2] - nums[i + 1]) < 0) rev++;
  }
  let m5 = 0, m10 = 0, odd = 0;
  for (let i = 0; i < n; i++) {
    if (nums[i] % 5 === 0) m5++;
    if (nums[i] % 10 === 0) m10++;
    if (nums[i] % 2 === 1) odd++;
  }
  feats.push(rev / Math.max(1, n - 2), m5 / n, m10 / n, odd / n);
  return Float64Array.from(feats);
}

function cloudSignatureVector(nums) {
  const scaled = nums.map((v) => v / 355.0);
  const feats = [];
  const subs = [scaled, ...splitArray(scaled, 4)];
  for (const sub of subs) {
    const cp = backwardCloudPos(sub);
    const ca = backwardCloudAbs(sub);
    feats.push(cp.ex, cp.en, cp.he, ca.he);
  }
  const jumps = [];
  for (let i = 0; i < scaled.length - 1; i++) {
    jumps.push(Math.abs(scaled[i + 1] - scaled[i]));
  }
  const cjp = backwardCloudPos(jumps);
  const cja = backwardCloudAbs(jumps);
  feats.push(cjp.ex, cjp.en, cjp.he, cja.he);

  const segMeans = splitArray(scaled, 8).map((s) => s.reduce((a, b) => a + b, 0) / Math.max(1, s.length));
  const csp = backwardCloudPos(segMeans);
  const csa = backwardCloudAbs(segMeans);
  feats.push(csp.ex, csp.en, csp.he, csa.he);
  return Float64Array.from(feats);
}

function l2Normalize(vec) {
  let sq = 0;
  for (let i = 0; i < vec.length; i++) sq += vec[i] * vec[i];
  const norm = Math.max(Math.sqrt(sq), 1e-9);
  const out = new Float64Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

function dotVec(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function embedSequence(nums, bank) {
  const rawBlocks = {
    hellinger: hellingerHist(nums),
    ordered: orderedBlockFeature(nums),
    dynamics: sequenceDynamicsFeature(nums),
    cloud: cloudSignatureVector(nums),
  };

  const parts = [];
  for (const name of bank.block_order) {
    const w = bank.block_weights[name];
    const B = rawBlocks[name];
    const mu = bank.standardizer[name].mean;
    const sc = bank.standardizer[name].scale;
    const z = new Float64Array(B.length);
    for (let i = 0; i < B.length; i++) {
      z[i] = (B[i] - mu[i]) / sc[i];
    }
    const zUnit = l2Normalize(z);
    const sw = Math.sqrt(w);
    for (let i = 0; i < zUnit.length; i++) {
      parts.push(sw * zUnit[i]);
    }
  }

  let x = Float64Array.from(parts);
  for (const basisVec of bank.nuisance_basis || []) {
    const proj = dotVec(x, basisVec);
    for (let i = 0; i < x.length; i++) {
      x[i] -= proj * basisVec[i];
    }
  }
  x = l2Normalize(x);

  // Project via global_mean & W_whiten (D x k_disc)
  const D = x.length;
  const kDisc = bank.W_whiten[0].length;
  const zOut = new Float64Array(kDisc);
  const gm = bank.global_mean;
  const W = bank.W_whiten;
  for (let i = 0; i < D; i++) {
    const diff = x[i] - gm[i];
    const row = W[i];
    for (let j = 0; j < kDisc; j++) {
      zOut[j] += diff * row[j];
    }
  }
  return l2Normalize(zOut);
}

function zScoreArray(arr) {
  const n = arr.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += arr[i];
  const mu = sum / n;
  let v = 0;
  for (let i = 0; i < n; i++) {
    const d = arr[i] - mu;
    v += d * d;
  }
  const std = Math.max(Math.sqrt(v / n), 1e-8);
  return arr.map((x) => (x - mu) / std);
}

function medianOf(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : 0.5 * (s[mid - 1] + s[mid]);
}

export function checkSequenceAuthenticity(sequences) {
  const lag1s = [];
  const closeRates = [];
  for (const nums of sequences) {
    const n = nums.length;
    if (n < 20) continue;
    let mean = 0;
    for (const v of nums) mean += v;
    mean /= n;
    let num = 0, den = 1e-12, close = 0;
    for (let i = 0; i < n; i++) {
      den += (nums[i] - mean) ** 2;
      if (i < n - 1) {
        num += (nums[i] - mean) * (nums[i + 1] - mean);
        if (Math.abs(nums[i + 1] - nums[i]) <= 20) close++;
      }
    }
    lag1s.push(num / den);
    closeRates.push(close / (n - 1));
  }
  if (!lag1s.length) return { looksLikeLLM: false, medLag1: 0, medCloseRate: 1 };
  const medLag1 = medianOf(lag1s);
  const medCloseRate = medianOf(closeRates);
  // Genuine autoregressive LLMs bounce between high and low numbers (negative lag-1 autocorrelation)
  const looksLikeLLM = !(medLag1 > -0.18 && medCloseRate > 0.08);
  return { looksLikeLLM, medLag1, medCloseRate };
}

export function detectModelFromSequences(sequences, bank) {
  const validSeqs = sequences.filter((s) => s.length >= 60);
  if (!validSeqs.length) {
    throw new Error("At least one response with ≥ 60 valid integers in [1, 355] is required.");
  }

  const Zq = validSeqs.map((s) => embedSequence(s, bank));
  const K = Zq.length;
  const M = bank.models.length;
  const kDim = Zq[0].length;
  const sigma2 = bank.sigma_star * bank.sigma_star;

  // Query centroid on unit sphere
  const qMean = new Float64Array(kDim);
  for (let q = 0; q < K; q++) {
    for (let j = 0; j < kDim; j++) qMean[j] += Zq[q][j] / K;
  }
  const qUnit = l2Normalize(qMean);

  const cosScores = new Float64Array(M);
  const fieldPotentials = new Float64Array(M);
  const knnNegDists = new Float64Array(M);
  const totalPotentials = new Float64Array(M);

  for (let m = 0; m < M; m++) {
    const mdl = bank.models[m];
    const cent = mdl.centroid;
    let cSum = 0;
    for (let q = 0; q < K; q++) {
      cSum += dotVec(Zq[q], cent);
    }
    cosScores[m] = cSum / K;

    const pts = mdl.points;
    const nPts = pts.length;
    const potPerQ = [];
    const knnPerQ = [];

    for (let q = 0; q < K; q++) {
      const d2s = new Array(nPts);
      for (let p = 0; p < nPts; p++) {
        d2s[p] = Math.max(0, 2.0 - 2.0 * dotVec(Zq[q], pts[p]));
      }
      const sorted = [...d2s].sort((a, b) => a - b);
      const kPot = Math.min(12, nPts);
      let nearPot = 0;
      for (let i = 0; i < kPot; i++) nearPot += Math.exp(-sorted[i] / sigma2);
      nearPot /= kPot;

      let fullPot = 0;
      for (let i = 0; i < nPts; i++) fullPot += Math.exp(-d2s[i] / sigma2);
      fullPot /= nPts;

      potPerQ.push(0.65 * nearPot + 0.35 * fullPot);

      const kEff = Math.min(7, nPts);
      let kSum = 0;
      for (let i = 0; i < kEff; i++) kSum += sorted[i];
      knnPerQ.push(kSum / kEff);
    }

    fieldPotentials[m] = potPerQ.reduce((a, b) => a + b, 0) / K;
    knnNegDists[m] = -medianOf(knnPerQ);

    const d2Cent = Math.max(0, 2.0 - 2.0 * dotVec(cent, qUnit));
    const centPot = Math.exp(-d2Cent / sigma2);
    totalPotentials[m] = 0.55 * fieldPotentials[m] + 0.45 * centPot;
  }

  const zCos = zScoreArray(Array.from(cosScores));
  const zPot = zScoreArray(Array.from(totalPotentials));
  const zKnn = zScoreArray(Array.from(knnNegDists));

  const hybridScores = new Float64Array(M);
  for (let m = 0; m < M; m++) {
    hybridScores[m] = 0.50 * zPot[m] + 0.35 * zCos[m] + 0.15 * zKnn[m];
  }

  // Calibrated closed-set softmax probabilities over hybrid score
  const tau = 2.2;
  let maxLogit = -Infinity;
  for (let m = 0; m < M; m++) {
    if (tau * hybridScores[m] > maxLogit) maxLogit = tau * hybridScores[m];
  }
  const expVals = new Float64Array(M);
  let sumExp = 0;
  for (let m = 0; m < M; m++) {
    expVals[m] = Math.exp(tau * hybridScores[m] - maxLogit);
    sumExp += expVals[m];
  }

  const order = Array.from({ length: M }, (_, i) => i).sort((a, b) => hybridScores[b] - hybridScores[a]);
  const bestIdx = order[0];
  const bestModel = bank.models[bestIdx];

  // Open-set risk & multi-query fogging diagnostics
  const maxPot = Math.max(...totalPotentials);
  const maxCos = Math.max(...cosScores);
  const distToBest = Math.sqrt(Math.max(0, 2.0 - 2.0 * maxCos));
  const relRadiusDist = distToBest / Math.max(bestModel.radius, 0.20);
  const openSetRisk = 0.65 * (-Math.log(Math.max(maxPot, 1e-12))) + 0.35 * relRadiusDist;
  const isUnknownFlagged = openSetRisk >= bank.open_set_risk_threshold;

  // Per-query affinity cloud across K queries
  const perQueryAff = Zq.map((zq) => Math.max(0, Math.min(1, 0.5 * (1.0 + dotVec(zq, bestModel.centroid)))));
  const queryCloud = backwardCloudPos(perQueryAff);

  // Aggregate empirical histogram & backward normal cloud of all sampled integers
  const allNums = validSeqs.flat();
  const valueCloud = backwardCloudAbs(allNums);
  const counts = new Float64Array(DIM);
  for (const v of allNums) counts[v - 1] += 1;
  const expBin = allNums.length / DIM;
  const bins71 = [];
  for (let b = 0; b < 355; b += 5) {
    let mx = 0;
    for (let k = 0; k < 5; k++) {
      mx = Math.max(mx, counts[b + k] / expBin);
    }
    bins71.push(Number(mx.toFixed(2)));
  }
  const topSampled = Array.from({ length: DIM }, (_, i) => ({
    num: i + 1,
    count: counts[i],
    ratio: Number((counts[i] / expBin).toFixed(2)),
  }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Family-level aggregation
  const famProbs = {};
  for (let m = 0; m < M; m++) {
    const fn = bank.models[m].family_name;
    famProbs[fn] = (famProbs[fn] || 0) + expVals[m] / sumExp;
  }
  const topFamilies = Object.entries(famProbs)
    .map(([family_name, prob]) => ({ family_name, prob }))
    .sort((a, b) => b.prob - a.prob)
    .slice(0, 5);

  const auth = checkSequenceAuthenticity(validSeqs);

  return {
    nValidQueries: K,
    totalIntegers: allNums.length,
    authenticity: auth,
    prediction: {
      ...bestModel,
      closedSetProb: expVals[bestIdx] / sumExp,
      fieldPotential: totalPotentials[bestIdx],
      cosineSim: cosScores[bestIdx],
    },
    openSet: {
      risk: openSetRisk,
      threshold: bank.open_set_risk_threshold,
      isUnknownFlagged,
      maxPotential: maxPot,
    },
    consistencyCloud: {
      ...queryCloud,
      perQueryAff,
      mixedSuspected: K >= 3 && queryCloud.cd >= 1.0 && queryCloud.en >= 0.025,
    },
    valueCloud,
    bins71,
    topSampled,
    topCandidates: order.slice(0, 8).map((idx, rank) => ({
      rank: rank + 1,
      id: bank.models[idx].id,
      name: bank.models[idx].name,
      family: bank.models[idx].family,
      family_name: bank.models[idx].family_name,
      score: Number(hybridScores[idx].toFixed(3)),
      prob: expVals[idx] / sumExp,
      potential: Number(totalPotentials[idx].toFixed(4)),
      top5: bank.models[idx].top5,
      concepts: bank.models[idx].concepts,
    })),
    topFamilies,
  };
}
