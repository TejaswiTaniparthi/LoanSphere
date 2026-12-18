import type {
  MLFeatureContribution,
  MLRiskAssessment,
  MLTrainingMetrics,
  RiskTier,
} from '../types/finchain';

export interface SyntheticBorrowerRecord {
  monthlyIncome: number;
  existingDebt: number;
  repaymentHistoryScore: number;
  requestedAmount: number;
  tenureMonths: number;
  defaulted: 0 | 1;
}

interface FeatureSpec {
  key: string;
  label: string;
  extract: (r: Omit<SyntheticBorrowerRecord, 'defaulted'>) => number;
  format: (r: Omit<SyntheticBorrowerRecord, 'defaulted'>) => string;
}

const FEATURE_SPECS: FeatureSpec[] = [
  {
    key: 'monthlyIncome',
    label: 'Monthly Income',
    extract: (r) => Math.log1p(Math.max(1000, r.monthlyIncome)),
    format: (r) => `₹${r.monthlyIncome.toLocaleString('en-IN')}/mo`,
  },
  {
    key: 'debtToIncome',
    label: 'Existing Debt-to-Income Ratio',
    extract: (r) =>
      Math.min(4.0, r.existingDebt / Math.max(1, r.monthlyIncome * 12)),
    format: (r) =>
      `${((r.existingDebt / Math.max(1, r.monthlyIncome * 12)) * 100).toFixed(1)}% annual DTI`,
  },
  {
    key: 'repaymentHistory',
    label: 'Repayment History Score',
    extract: (r) => r.repaymentHistoryScore / 100,
    format: (r) => `${r.repaymentHistoryScore}/100`,
  },
  {
    key: 'loanBurden',
    label: 'Requested Loan Burden',
    extract: (r) =>
      Math.min(4.0, r.requestedAmount / Math.max(1, r.monthlyIncome * 12)),
    format: (r) =>
      `${((r.requestedAmount / Math.max(1, r.monthlyIncome * 12)) * 100).toFixed(1)}% of annual income`,
  },
  {
    key: 'tenureMonths',
    label: 'Repayment Tenure',
    extract: (r) => r.tenureMonths / 60,
    format: (r) => `${r.tenureMonths} months`,
  },
];

/** Deterministic Mulberry32 PRNG so dataset generation is reproducible */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

/**
 * Generates 250 synthetic borrower records with realistic correlations and
 * probabilistic default labels sampled from a latent credit-risk distribution.
 */
export function generateSyntheticDataset(
  count = 250,
  seed = 202604
): SyntheticBorrowerRecord[] {
  const rand = createSeededRng(seed);
  const records: SyntheticBorrowerRecord[] = [];

  for (let i = 0; i < count; i++) {
    // Log-uniform-like monthly income between 24,000 and 320,000 INR
    const uInc = rand();
    const monthlyIncome = Math.round(24000 * Math.pow(13.3, uInc) / 500) * 500;

    // Repayment score skewed realistically between 28 and 99
    const repaymentHistoryScore = Math.min(
      99,
      Math.max(25, Math.round(30 + rand() * 68 + (rand() - 0.5) * 8))
    );

    // Existing debt correlated loosely with income + risk propensity
    const debtMult = rand() * 1.45;
    const existingDebt = Math.round((monthlyIncome * 12 * debtMult) / 1000) * 1000;

    // Requested loan amount between 40,000 and 22,00,000
    const reqMult = 0.15 + rand() * 1.15;
    const requestedAmount =
      Math.max(40000, Math.round((monthlyIncome * 12 * reqMult) / 5000) * 5000);

    const tenureOptions = [6, 12, 18, 24, 36, 48, 60];
    const tenureMonths =
      tenureOptions[Math.floor(rand() * tenureOptions.length)];

    // Latent ground-truth log-odds (used only to generate realistic synthetic dataset labels)
    const dti = existingDebt / (monthlyIncome * 12);
    const lti = requestedAmount / (monthlyIncome * 12);
    const repNorm = (repaymentHistoryScore - 65) / 20;
    const incNorm = (Math.log(monthlyIncome) - 11.1) / 0.7;
    const tenNorm = (tenureMonths - 24) / 18;
    const noise = (rand() + rand() - 1) * 0.45;

    const latentLogit =
      -0.45 -
      0.85 * incNorm +
      1.35 * dti -
      1.55 * repNorm +
      1.15 * lti +
      0.22 * tenNorm +
      noise;

    const pDefault = sigmoid(latentLogit);
    const defaulted: 0 | 1 = rand() < pDefault ? 1 : 0;

    records.push({
      monthlyIncome,
      existingDebt,
      repaymentHistoryScore,
      requestedAmount,
      tenureMonths,
      defaulted,
    });
  }

  return records;
}

export class LogisticRegressionCreditModel {
  public readonly weights: number[];
  public readonly bias: number;
  public readonly means: number[];
  public readonly stds: number[];
  public readonly metrics: MLTrainingMetrics;
  public readonly dataset: SyntheticBorrowerRecord[];

  private constructor(params: {
    weights: number[];
    bias: number;
    means: number[];
    stds: number[];
    metrics: MLTrainingMetrics;
    dataset: SyntheticBorrowerRecord[];
  }) {
    this.weights = params.weights;
    this.bias = params.bias;
    this.means = params.means;
    this.stds = params.stds;
    this.metrics = params.metrics;
    this.dataset = params.dataset;
  }

  /**
   * Trains a Logistic Regression classifier via batch Gradient Descent
   * on 250 synthetic borrower records (80% train / 20% validation split).
   */
  public static trainFromSyntheticData(options?: {
    epochs?: number;
    learningRate?: number;
    l2Lambda?: number;
    datasetSize?: number;
    seed?: number;
  }): LogisticRegressionCreditModel {
    const epochs = options?.epochs ?? 500;
    const learningRate = options?.learningRate ?? 0.22;
    const l2Lambda = options?.l2Lambda ?? 0.001;
    const datasetSize = options?.datasetSize ?? 250;
    const seed = options?.seed ?? 202604;

    const dataset = generateSyntheticDataset(datasetSize, seed);
    const trainCount = Math.floor(dataset.length * 0.8);
    const trainSet = dataset.slice(0, trainCount);
    const testSet = dataset.slice(trainCount);

    const numFeatures = FEATURE_SPECS.length;

    // Extract raw feature matrices
    const rawTrainX = trainSet.map((rec) =>
      FEATURE_SPECS.map((spec) => spec.extract(rec))
    );
    const trainY = trainSet.map((rec) => rec.defaulted);

    const rawTestX = testSet.map((rec) =>
      FEATURE_SPECS.map((spec) => spec.extract(rec))
    );
    const testY = testSet.map((rec) => rec.defaulted);

    // Compute mean & std strictly from training fold
    const means = new Array<number>(numFeatures).fill(0);
    const stds = new Array<number>(numFeatures).fill(1);

    for (let j = 0; j < numFeatures; j++) {
      let sum = 0;
      for (let i = 0; i < trainCount; i++) {
        sum += rawTrainX[i][j];
      }
      means[j] = sum / trainCount;

      let sqSum = 0;
      for (let i = 0; i < trainCount; i++) {
        const diff = rawTrainX[i][j] - means[j];
        sqSum += diff * diff;
      }
      stds[j] = Math.max(1e-6, Math.sqrt(sqSum / trainCount));
    }

    const standardizeRow = (row: number[]) =>
      row.map((val, j) => (val - means[j]) / stds[j]);

    const trainX = rawTrainX.map(standardizeRow);
    const testX = rawTestX.map(standardizeRow);

    // Initialize weights & bias to zero
    const weights = new Array<number>(numFeatures).fill(0);
    let bias = 0;
    const lossHistory: number[] = [];

    // Batch Gradient Descent optimization
    for (let epoch = 0; epoch < epochs; epoch++) {
      const gradW = new Array<number>(numFeatures).fill(0);
      let gradB = 0;
      let totalLoss = 0;

      for (let i = 0; i < trainCount; i++) {
        let z = bias;
        for (let j = 0; j < numFeatures; j++) {
          z += weights[j] * trainX[i][j];
        }
        const pred = sigmoid(z);
        const y = trainY[i];
        const eps = 1e-12;
        totalLoss += -(
          y * Math.log(Math.max(eps, pred)) +
          (1 - y) * Math.log(Math.max(eps, 1 - pred))
        );

        const err = pred - y;
        gradB += err;
        for (let j = 0; j < numFeatures; j++) {
          gradW[j] += err * trainX[i][j];
        }
      }

      // Update parameters with L2 regularization
      bias -= learningRate * (gradB / trainCount);
      for (let j = 0; j < numFeatures; j++) {
        weights[j] -=
          learningRate * (gradW[j] / trainCount + l2Lambda * weights[j]);
      }

      if (epoch % 25 === 0 || epoch === epochs - 1) {
        lossHistory.push(Number((totalLoss / trainCount).toFixed(4)));
      }
    }

    const computeAccuracy = (X: number[][], Y: number[]) => {
      let correct = 0;
      for (let i = 0; i < X.length; i++) {
        let z = bias;
        for (let j = 0; j < numFeatures; j++) {
          z += weights[j] * X[i][j];
        }
        const predClass = sigmoid(z) >= 0.5 ? 1 : 0;
        if (predClass === Y[i]) correct++;
      }
      return X.length > 0 ? correct / X.length : 0;
    };

    const trainAccuracy = computeAccuracy(trainX, trainY);
    const testAccuracy = computeAccuracy(testX, testY);
    const finalLogLoss = lossHistory[lossHistory.length - 1] ?? 0;

    const metrics: MLTrainingMetrics = {
      datasetSize: dataset.length,
      trainSize: trainCount,
      testSize: testSet.length,
      epochs,
      learningRate,
      trainAccuracy,
      testAccuracy,
      finalLogLoss,
      lossHistory,
      bias,
      weights: FEATURE_SPECS.map((spec, j) => ({
        key: spec.key,
        label: spec.label,
        weight: weights[j],
        mean: means[j],
        std: stds[j],
      })),
      trainedAt: new Date().toISOString(),
    };

    return new LogisticRegressionCreditModel({
      weights,
      bias,
      means,
      stds,
      metrics,
      dataset,
    });
  }

  /**
   * Evaluates a loan application using the learned Logistic Regression weights
   * and returns default probability, 300-850 credit score, risk tier, and XAI breakdown.
   */
  public evaluate(input: {
    monthlyIncome: number;
    existingDebt: number;
    repaymentHistoryScore: number;
    requestedAmount: number;
    tenureMonths: number;
  }): MLRiskAssessment {
    let z = this.bias;
    const contributions: MLFeatureContribution[] = [];

    for (let j = 0; j < FEATURE_SPECS.length; j++) {
      const spec = FEATURE_SPECS[j];
      const rawExtracted = spec.extract(input);
      const normalizedValue = (rawExtracted - this.means[j]) / this.stds[j];
      const weight = this.weights[j];
      const logitContribution = weight * normalizedValue;
      z += logitContribution;

      // Negative contribution to default log-odds = positive safety impact
      const safetyImpact = -logitContribution;

      contributions.push({
        featureKey: spec.key,
        label: spec.label,
        rawValueFormatted: spec.format(input),
        normalizedValue,
        weight,
        safetyImpact,
      });
    }

    const defaultProbability = sigmoid(z);
    const creditScore = Math.min(
      850,
      Math.max(300, Math.round(850 - defaultProbability * 550))
    );

    let riskTier: RiskTier = 'Medium';
    if (defaultProbability < 0.28) {
      riskTier = 'Low';
    } else if (defaultProbability > 0.56) {
      riskTier = 'High';
    }

    // Sort XAI features by absolute magnitude so top drivers appear clearly
    contributions.sort(
      (a, b) => Math.abs(b.safetyImpact) - Math.abs(a.safetyImpact)
    );

    return {
      defaultProbability,
      creditScore,
      riskTier,
      logitZ: z,
      interceptBias: this.bias,
      contributions,
      modelVersion: `LogReg-GD-${this.metrics.epochs}e`,
      evaluatedAt: new Date().toISOString(),
    };
  }
}
