# w-cluster
A tool for data PCA(Principle Component Analysis) and cluster(K-Means, K-Medoids & e-means).

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-cluster.svg?style=flat)](https://npmjs.org/package/w-cluster) 
[![license](https://img.shields.io/npm/l/w-cluster.svg?style=flat)](https://npmjs.org/package/w-cluster) 
[![npm download](https://img.shields.io/npm/dt/w-cluster.svg)](https://npmjs.org/package/w-cluster) 
[![npm download](https://img.shields.io/npm/dm/w-cluster.svg)](https://npmjs.org/package/w-cluster) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-cluster.svg)](https://www.jsdelivr.com/package/npm/w-cluster)

## 定位
資料主成分分析(PCA)與K-Means/K-Medoids分群之工具套件

## 何時用 / 不適用
- 適用:多欄數值資料做主成分分析(PCA)降維
- 適用:依各列數值之相似度做K-Means、K-Medoids或e-means分群
- 適用:以自訂距離函數做可重現之K-Medoids分群(PAM;資料量大用CLARA並給`seed`),0/1列可用`phiBitset`之phi距離(依兩列是否同步)
- 適用:Node.js與瀏覽器皆可使用(瀏覽器另有以Web Worker執行之範例)
- 不適用:迴歸與一般統計分析請用`w-statistic`;最佳化與搜尋請用`w-optimization`;空間內插請用`w-kriging`
- 不適用:不含階層式分群與DBSCAN

## API 一覽
<!-- wpt:api:start files=WCluster.mjs,pamMedoids.mjs,claraMedoids.mjs,phiBitset.mjs -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WCluster.PCA | data, [opt], [opt.scale], [opt.nCompNIPALS] | 數據主成分分析(Principal Component Analysis, PCA) |
| WCluster.cluster | data, [opt], [opt.kNumber], [opt.nCompNIPALS], [opt.mode], [opt.usePCA], [opt.funDist], [opt.useMethod], [opt.seed], [opt.nEpochs], [opt.batchSize], [opt.alpha0], [opt.batchLaw], [opt.unusedThreshold], [opt.init] | 針對數據陣列做分群 |
| pamMedoids | n, funDist, k, [opt], [opt.maxIter], [opt.tol], [opt.debug], [opt.funLog] | PAM(BUILD + SWAP)之 k-medoids:於 n 個點中選 k 個中心使各點至最近之中心之距離和最小(區域最佳解) |
| claraMedoids | n, funDist, k, [opt], [opt.seed], [opt.nSamples], [opt.sampleSize], [opt.maxIter], [opt.tol], [opt.debug], [opt.funLog] | CLARA(抽樣版之 k-medoids):抽 nSamples 組各 sampleSize 個點之樣本(第 2 組起含當下最佳之中心)，各組以 PAM(BUILD + SWAP)求中心，再把全體指派到最近之中心，取全體之總距離最小之一組 |
| phiBitset | rows | 0/1 列之 phi 相關之距離(1 − phi)之位元打包版 |

<!-- wpt:api:end -->

## Example
To view some examples for more understanding, visit examples:

> **PCA:** [ex-PCA.html](https://yuda-lyu.github.io/w-cluster/examples/ex-PCA.html) [[source code](https://github.com/yuda-lyu/w-cluster/blob/master/docs/examples/ex-PCA.html)]

> **cluster:** [ex-cluster.html](https://yuda-lyu.github.io/w-cluster/examples/ex-cluster.html) [[source code](https://github.com/yuda-lyu/w-cluster/blob/master/docs/examples/ex-cluster.html)]

> **cluster with web worker:** [ex-cluster-webworker.html](https://yuda-lyu.github.io/w-cluster/examples/ex-cluster-webworker.html) [[source code](https://github.com/yuda-lyu/w-cluster/blob/master/docs/examples/ex-cluster-webworker.html)] * WebWorkers(from blob) does not support IE11.

## Installation

### Using npm(ES6 module):
```alias
npm i w-cluster
```

#### Example for PCA(Principle Component Analysis):
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-cluster/blob/master/g-PCA.mjs)]
```alias

async function testPCA() {

    let mat = [
        [40, 50, 60],
        [50, 70, 60],
        [80, 70, 90],
        [50, 60, 80]
    ]
    console.log('mat', mat)
    // => mat [ [ 40, 50, 60 ], [ 50, 70, 60 ], [ 80, 70, 90 ], [ 50, 60, 80 ] ]

    let resMat = await WCluster.PCA(mat, { nCompNIPALS: 2 })
    console.log(resMat)
    // => [
    //   [ -1.704002697669786, 0.43087564048799354 ],
    //   [ -0.2509699164590232, -1.1519035967558147 ],
    //   [ 1.9913098008410954, 0.23244503334983269 ],
    //   [ -0.03633718671228592, 0.48858292291798827 ]
    // ]

    let mat2 = [
        [1040, 50, 60],
        [1050, 70, 60],
        [1080, 70, 90],
        [1050, 60, 80]
    ]
    console.log('mat2', mat2)
    // => mat [ [ 1040, 50, 60 ], [ 1050, 70, 60 ], [ 1080, 70, 90 ], [ 1050, 60, 80 ] ]

    let resMat2 = await WCluster.PCA(mat2, { nCompNIPALS: 2 })
    console.log(resMat2)
    // => [
    //   [ -1.704002697669786, 0.43087564048799354 ],
    //   [ -0.2509699164590232, -1.1519035967558147 ],
    //   [ 1.9913098008410954, 0.23244503334983269 ],
    //   [ -0.03633718671228592, 0.48858292291798827 ]
    // ]

    let mat3 = [
        [11040, 50, 60],
        [13050, 70, 60],
        [15080, 70, 90],
        [17050, 60, 80]
    ]
    console.log('mat3', mat3)
    // => mat [ [ 11040, 50, 60 ], [ 13050, 70, 60 ], [ 15080, 70, 90 ], [ 17050, 60, 80 ] ]

    let resMat3 = await WCluster.PCA(mat3, { nCompNIPALS: 2 })
    console.log(resMat3)
    // => [
    //   [ -1.8599655569892897, 0.4908764271508211 ],
    //   [ -0.3950941652793108, -1.0977355294143445 ],
    //   [ 1.3430199944041517, -0.17213692267477554 ],
    //   [ 0.912039727864449, 0.778996024938299 ]
    // ]

}
testPCA()
    .catch((err) => {
        console.log(err)
    })

```

#### Example for cluster:
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-cluster/blob/master/g-cluster.mjs)]
```alias

async function testCluster() {
    let mode = 'k-medoids'

    let mat = [
        [40, 50, 60],
        [50, 70, 60],
        [80, 70, 90],
        [50, 60, 80]
    ]
    console.log('mat', mat)
    // => mat [ [ 40, 50, 60 ], [ 50, 70, 60 ], [ 80, 70, 90 ], [ 50, 60, 80 ] ]

    let resMat = await WCluster.cluster(mat, { mode, kNumber: 2, nCompNIPALS: 2 })
    console.log(JSON.stringify(resMat, null, 2))
    // => {
    //   "keys": null,
    //   "ginds": [
    //     [ 0, 1, 3 ],
    //     [ 2 ]
    //   ],
    //   "gmat": [
    //     [
    //       [ -1.704002697669786, 0.43087564048799354 ],
    //       [ -0.2509699164590232, -1.1519035967558147 ],
    //       [ -0.03633718671228592, 0.48858292291798827 ]
    //     ],
    //     [
    //       [ 1.9913098008410954, 0.23244503334983269 ]
    //     ]
    //   ],
    //   "gltdt": [
    //     [
    //       [ 40, 50, 60 ],
    //       [ 50, 70, 60 ],
    //       [ 50, 60, 80 ]
    //     ],
    //     [
    //       [ 80, 70, 90 ]
    //     ]
    //   ]
    // }

    let mat2 = [
        [1040, 50, 60],
        [1050, 70, 60],
        [1080, 70, 90],
        [1050, 60, 80]
    ]
    console.log('mat2', mat2)
    // => mat [ [ 1040, 50, 60 ], [ 1050, 70, 60 ], [ 1080, 70, 90 ], [ 1050, 60, 80 ] ]

    let resMat2 = await WCluster.cluster(mat2, { mode, kNumber: 2, nCompNIPALS: 2 })
    console.log(JSON.stringify(resMat2, null, 2))
    // => {
    //   "keys": null,
    //   "ginds": [
    //     [ 0, 1, 3 ],
    //     [ 2 ]
    //   ],
    //   "gmat": [
    //     [
    //       [ -1.704002697669786, 0.43087564048799354 ],
    //       [ -0.2509699164590232, -1.1519035967558147 ],
    //       [ -0.03633718671228592, 0.48858292291798827 ]
    //     ],
    //     [
    //       [ 1.9913098008410954, 0.23244503334983269 ]
    //     ]
    //   ],
    //   "gltdt": [
    //     [
    //       [ 1040, 50, 60 ],
    //       [ 1050, 70, 60 ],
    //       [ 1050, 60, 80 ]
    //     ],
    //     [
    //       [ 1080, 70, 90 ]
    //     ]
    //   ]
    // }

    let mat3 = [
        [11040, 50, 60],
        [13050, 70, 60],
        [15080, 70, 90],
        [17050, 60, 80]
    ]
    console.log('mat3', mat3)
    // => mat [ [ 11040, 50, 60 ], [ 13050, 70, 60 ], [ 15080, 70, 90 ], [ 17050, 60, 80 ] ]

    let resMat3 = await WCluster.cluster(mat3, { mode, kNumber: 2, nCompNIPALS: 2 })
    console.log(JSON.stringify(resMat3, null, 2))
    // => {
    //   "keys": null,
    //   "ginds": [
    //     [ 1, 2, 3 ],
    //     [ 0 ]
    //   ],
    //   "gmat": [
    //     [
    //       [ -0.3950941652793108, -1.0977355294143445 ],
    //       [ 1.3430199944041517, -0.17213692267477554 ],
    //       [ 0.912039727864449, 0.778996024938299 ]
    //     ],
    //     [
    //       [ -1.8599655569892897, 0.4908764271508211 ]
    //     ]
    //   ],
    //   "gltdt": [
    //     [
    //       [ 13050, 70, 60 ],
    //       [ 15080, 70, 90 ],
    //       [ 17050, 60, 80 ]
    //     ],
    //     [
    //       [ 11040, 50, 60 ]
    //     ]
    //   ]
    // }

    let ltdt = [
        { name: 'Cameron', a: 40, b: 50, c: 60 },
        { name: 'Buckley', a: 50, b: 70, c: 60 },
        { name: 'Paul', a: 80, b: 70, c: 90 },
        { name: 'Fawcett', a: 50, b: 60, c: 80 },
    ]
    console.log('ltdt', ltdt)
    // => ltdt [
    //     { name: 'Cameron', a: 40, b: 50, c: 60 },
    //     { name: 'Buckley', a: 50, b: 70, c: 60 },
    //     { name: 'Paul', a: 80, b: 70, c: 90 },
    //     { name: 'Fawcett', a: 50, b: 60, c: 80 }
    // ]

    let resLtdt = await WCluster.cluster(ltdt, { mode, kNumber: 2, nCompNIPALS: 2 })
    console.log(JSON.stringify(resLtdt, null, 2))
    // => {
    //   "keys": [ "a", "b", "c" ],
    //   "ginds": [
    //     [ 0, 1, 3 ],
    //     [ 2 ]
    //   ],
    //   "gmat": [
    //     [
    //       [ -1.704002697669786, 0.43087564048799354 ],
    //       [ -0.2509699164590232, -1.1519035967558147 ],
    //       [ -0.03633718671228592, 0.48858292291798827 ]
    //     ],
    //     [
    //       [ 1.9913098008410954, 0.23244503334983269 ]
    //     ]
    //   ],
    //   "gltdt": [
    //     [
    //       { "name": "Cameron", "a": 40, "b": 50, "c": 60 },
    //       { "name": "Buckley", "a": 50, "b": 70, "c": 60 },
    //       { "name": "Fawcett", "a": 50, "b": 60, "c": 80 }
    //     ],
    //     [
    //       { "name": "Paul", "a": 80, "b": 70, "c": 90 }
    //     ]
    //   ]
    // }

}
testCluster()
    .catch((err) => {
        console.log(err)
    })

```

#### Example for cluster with e-means:
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-cluster/blob/master/g-cluster-eMeans.mjs)]

`mode: 'e-means'` runs e-means (Bessa et al., *e-means: outperforming k-means (in one-tenth the epochs)*, [arXiv:2611.09501](https://arxiv.org/abs/2611.09501)), a mini-batch k-means with exponential-moving-average centroid updates, a cosine-annealed step, dead-cluster revival and a last-epoch-mean finalization. It is pure JavaScript, runs on the CPU in a single thread (no GPU, WebGPU, WebGL, WASM or native addon), and the batch size and the step are set by the paper's scaling laws, so the only option you usually need is `nEpochs`. The result has the same shape as the other modes.

```alias
let mat = [
    [40, 50, 60],
    [50, 70, 60],
    [80, 70, 90],
    [50, 60, 80]
]
let res = await WCluster.cluster(mat, { mode: 'e-means', kNumber: 2, nCompNIPALS: 2, seed: 0 })
console.log(res.ginds)
// => [ [ 1, 2, 3 ], [ 0 ] ]

//no PCA, 3 passes over the data
let res3 = await WCluster.cluster(mat, { mode: 'e-means', kNumber: 2, usePCA: false, seed: 0, nEpochs: 3 })
```

| option | default | meaning |
|---|---|---|
| `nEpochs` | 5 | passes over the data (may be fractional, e.g. 2.6; 0 < nEpochs <= 1000); below 1, at least one row is visited |
| `seed` | random | safe integer seed (number or numeric string), the result is reproducible when given; a given but invalid value is rejected (see "Breaking changes") |
| `batchSize`, `alpha0` | scaling laws | batch size and initial EMA step; leave unset to use the paper's laws |
| `batchLaw` | `'auto'` | `'auto'`, `'throughput'` or `'quality'`; `'auto'` uses `'quality'` (batches about 8 times smaller) when the dimension is at most 16. The dimension is the one after the PCA: with `usePCA: true` (the default) it is `nCompNIPALS` (default 2), so the default is `'quality'` |
| `unusedThreshold` | 0.1 (0 when d <= 2) | revival threshold; 0 turns revival off. `d` is the dimension after the PCA: with `usePCA: true` (the default) it is `nCompNIPALS` (default 2), so by default there is no revival |
| `init` | `'random'` | initial centroids: `'random'` (the paper's way, k rows drawn without replacement) or `'k-means++'` (greedy k-means++, see "Initialisation" below); any other value is treated as not given |

Notes: the elements of `data` must be valid numbers (numbers or numeric strings) with an absolute value of at most 1e100 (the values you give, checked before the PCA, with `usePCA` true or false), otherwise the promise is rejected with a message such as `invalid data[1][2]: must be a valid number` (the position only, never the value); an e-means option with an unexpected value is treated as not given and the default is used, except `kNumber` (an integer from 1 to the number of rows) and `seed` (a safe integer), which are rejected when given but invalid. All options are read with wsemi `getOptReader`: only the own properties of a plain object are read, each key once (a plain object has the prototype `Object.prototype` or `null`, the `Object.prototype` of another realm such as a `vm` context included); any other `opt` (a class instance, a `Date`, an object that only inherits the keys, a revoked `Proxy`) is rejected, and a key whose getter throws is treated as not given (rejected for `kNumber`, `seed`, `mode`, `usePCA` and `funDist`). The data are centered column by column before clustering (distances are unchanged), so a large common offset does not cost precision. A matrix is checked and converted once, at the same entry for every `mode` and for `usePCA` true or false (see "Breaking changes"), so numeric strings are accepted with or without PCA; pass `usePCA: false` to cluster the converted values without PCA.

##### Initialisation: `init: 'random'` (default) or `init: 'k-means++'`

The paper starts from k rows drawn at random, and that stays the default. `init: 'k-means++'` starts from greedy k-means++ instead (the same function and the same seed as the Lloyd k-means baseline in the evaluation: each new centroid is the best of 2 + floor(ln k) candidates drawn with probability proportional to the squared distance); every other step (batch size, step law, EMA, revival, finalization) is unchanged, and the distance computations of the initialisation are counted in the cost below. A given `initRows`/`initCentroids` (internal options of `emeans`) take precedence over `init`.

```alias
let rows = []
for (let i = 0; i < 300; i++) {
    let g = i % 3
    rows.push([g * 10 + (i % 7) * 0.1, g * -5 + (i % 11) * 0.05, (i % 13) * 0.02 + g])
}
let resR = await WCluster.cluster(rows, { mode: 'e-means', kNumber: 3, seed: 1 })
console.log(resR.ginds.map((g) => g.length))
// => [ 200, 48, 52 ]    (one cluster got two centroids and two clusters share one)
let resK = await WCluster.cluster(rows, { mode: 'e-means', kNumber: 3, seed: 1, init: 'k-means++' })
console.log(resK.ginds.map((g) => g.length))
// => [ 100, 100, 100 ]
```

Measured on the same synthetic data as the evaluation below (single-threaded, T = 5 passes which is the default, 5-24 seeds; scripts `evalInit.mjs`, `evalInitSmall.mjs`, tables in `REPORT.md`; the evaluation was run before the option was added and the shipped option is checked against it by the unit tests):

* **When it helps**: data made of well separated groups, where random initialisation often puts two centroids into one group and leaves two groups with one (more passes do not repair it; revival only repairs dead clusters). Test error of e-means, random to k-means++: separated mixture (50,000 rows, d = 64, k = 256) 24.28 to 22.30 (-8.1%), Zipf-sized mixture 24.32 to 22.97 (-5.6%), separated mixture with 5,000 rows (d = 32, k = 64) 12.03 to 11.29 (-6.1%) and with 20,000 rows 11.83 to 11.23 (-5.0%); k-means++ was better in every seed of these four. On small data the share of runs that end in a local solution fell from 31% to 0% (300 rows, 3 well separated groups), from 40% to 0% (500 rows, 4 groups), from 56% to 6% (1,000 rows, 6 groups) and from 97% to 34% (2,000 rows, 10 overlapping groups; k-means in this package: 33%).
* **When it does not matter**: unstructured or strongly overlapping data (uniform cube, stretched Gaussian, overlapping mixture: -0.03% to +0.09%, inside the seed noise; the two-dimensional uniform square was 0.8% better), a separated mixture with a very large n/k (100,000 rows, k = 64: -0.1%) and a small k (k = 8: -1.4%, inside the seed noise); and with fewer passes than the default on small data (T = 2.6 on the 500-row set: 16% of the runs were still wrong).
* **What it costs**: the initialisation needs about 3.6 to 7 passes worth of distance computations (it grows with ln k) and is not as well optimised as the nearest-centroid core, so e-means with `init: 'k-means++'` took 2.5 to 4 times the CPU time of the default and 0.65 to 0.85 times that of Lloyd with 25 passes (0.34 to 0.48 times the distance computations), i.e. the speed-up over Lloyd 25 passes drops from the 4-20 times of the default to about 1.2-1.5 times. Against Lloyd + k-means++ (25 passes) it takes about half the CPU time (0.45 to 0.53) with an equal or lower test error in 10 of the 11 datasets (0.6% higher in the other).
* **So**: keep the default when speed is the point or the data have no group structure; use `init: 'k-means++'` for clustered data when the extra initialisation time is acceptable and a split or merged group would hurt (small and medium data, or k of tens or more on well separated groups).

##### How much faster is e-means than k-means? (evaluation summary)

Measured with single-threaded JavaScript on the CPU only, e-means and a Lloyd k-means baseline share the same nearest-centroid code, the same data and the same random initial centroids, so only the algorithm differs. The scripts, raw results and full tables are in [toolg/evalEmeans](https://github.com/yuda-lyu/w-cluster/tree/master/toolg/evalEmeans) (`REPORT.md`). Errors are mean squared distances on a held-out test set (11 synthetic datasets, 5-8 seeds each).

* **Epochs and distance computations (hardware independent)**: e-means reaches the test error of Lloyd at 25 epochs after about 1-3 epochs (median over seeds, paper: 1.4-2.6), i.e. 8-25 times fewer point-to-centroid distance computations.
* **CPU time with the same code**: an e-means epoch costs 1.03-1.2 times a Lloyd epoch when the per-epoch work is large (n*k*d of about 4e7 or more; up to 1.3-2.4 times for smaller ones such as d = 2, k = 8 or n = 5,000, where the per-batch bookkeeping is no longer negligible), so the CPU time to reach the same error is about 4-20 times shorter. The speed-up comes from the algorithm, not from the hardware.
* **Quality at 25 epochs**: e-means has a lower test error than Lloyd at 25 epochs in 10 of the 11 datasets (-0.1% to -6.8%) and a 0.13% higher one in the remaining one (small k); the gain is under 1% on unstructured data and 2-7% on well separated mixtures, where dead-cluster revival does most of the work.
* **Where it does not hold**: against Lloyd initialised with greedy k-means++, e-means with random initialisation has a higher final error on well separated mixtures (-8% to -14% for k-means++ against -3% to -7% for e-means, relative to Lloyd with random initialisation); k-means++ needs about 2 + ln k epochs worth of distance computations just for the initialisation (`init: 'k-means++'`, described above, starts e-means from it and then matches that error at the cost listed there). The gain is small for small k, small n and low-dimensional data; the datasets here (5,000-100,000 rows, k from 8 to 256) are far smaller than the paper's (1 million to 10 billion rows), and the GPU speed-ups reported in the paper combine the algorithm's roughly ten-fold reduction in epochs with GPU kernels, of which only the first part is measured here.

| dataset (n, d, k) | epochs to match Lloyd@25 | distance computations saved | wall-clock saved | e-means T=2.6 | e-means T=25 | Lloyd + k-means++ @25 |
|---|---|---|---|---|---|---|
| separated mixture (50,000, 64, 256) | <= 1 | >= 25x | >= 20x | -6.0% | -6.8% | -13.9% |
| overlapping mixture (50,000, 32, 128) | 2.6 | 9.6x | 9.8x | -0.1% | -0.5% | +0.1% |
| Zipf-sized mixture (50,000, 64, 256) | 1.4 | 17.9x | 17.7x | -1.5% | -2.0% | -8.2% |
| uniform cube (50,000, 16, 128) | 1.7 | 14.7x | 12.5x | -0.2% | -0.3% | -0.1% |
| stretched Gaussian (30,000, 128, 128) | 3 | 8.3x | 9.0x | 0.0% | -0.1% | +0.0% |
| uniform square (100,000, 2, 100) | 2 | 12.5x | 10.5x | -1.5% | -2.8% | -2.3% |
| separated mixture, small k (20,000, 16, 8) | 2 | 12.5x | 4.7x | -2.5% | +0.1% | -4.0% |

Test errors are relative to Lloyd (random initialisation, same initial centroids) at 25 epochs, negative is better. Re-run with `node --expose-gc toolg/evalEmeans/evalRun.mjs <config>` and `node toolg/evalEmeans/evalReport.mjs` (the initialisation comparison: `node --expose-gc toolg/evalEmeans/evalInit.mjs <config>` and `node toolg/evalEmeans/evalInitSmall.mjs`).

##### Third-party notice

`src/WEmeans.mjs` is a JavaScript port of the e-means implementation in Faiss (`contrib/e_means`), which is distributed under the MIT license:

```
Copyright (c) Meta Platforms, Inc. and affiliates.

This source code is licensed under the MIT license found in the
LICENSE file in the root directory of this source tree.

MIT License

Copyright (c) Facebook, Inc. and its affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

#### Example for PAM and CLARA (k-medoids with a distance function) and the phi distance of 0/1 rows:
These functions are imported from their own files (not part of the `WCluster` object, like `jaccardBitset`). Points are given by their count `n` and a distance function `funDist(i, j)` of two point indexes (called only with `i !== j`; `pamMedoids` calls each pair once, `claraMedoids` may call a pair again). The distance must be symmetric: this is not checked, and the result is meaningless when it is not. The returned value must be a non-negative finite number, otherwise an error `invalid funDist(i, j): must return a non-negative finite number` is thrown. The distance of a point to itself is always 0. If the distance sums overflow to `Infinity` (in PAM: the sum of distances from every point to all others, even when the cost for `k > 1` would be finite; in CLARA also the total cost of a sample), an error `invalid funDist: must return distances whose sum is finite` is thrown.
- `pamMedoids(n, funDist, k, opt)` (`src/pamMedoids.mjs`): PAM (BUILD + SWAP, the swap computed as in FastPAM1). BUILD always picks exactly `k` medoids (also when the gain is 0, for example with duplicate points); SWAP takes the best swap of each round and stops when the decrease is not larger than `opt.tol` (default `1e-12`; an absolute value, give a larger one for distances far above 1). Ties (equal floating-point values) go to the smaller index; a point belongs to its nearest medoid, ties to the medoid at the smaller position (so with duplicate points a later medoid may have no member). `opt.maxIter` (default `100000`, `0` = BUILD only). Returns `{ medoids, assign, cost, iters }` (`assign[i]` is the position in `medoids`). It builds the full `n × n` distance matrix (8·n² bytes).
- `claraMedoids(n, funDist, k, opt)` (`src/claraMedoids.mjs`): CLARA; `opt.nSamples` samples (default 5) of `opt.sampleSize` points (default `40 + 2k`, at most `n`), each solved by the PAM above; from the second sample on, the sample holds the best medoids so far; every point is then assigned and the sample with the smallest total distance wins. `opt.seed` (a safe integer) makes it reproducible (mulberry32, 32-bit output ÷ 2^32); a given but invalid `seed` and an `opt` that is not a plain object are rejected (`invalid opt.seed: must be a safe integer`, `invalid opt: must be a readable object`); without `seed`, `Math.random` is used. Returns `{ medoids, assign, cost, bestSample, sampleCosts, iters }`.
- `phiBitset(rows)` (`src/phiBitset.mjs`): the phi coefficient (the Pearson correlation of two 0/1 rows, `phi = (N·n11 − n1·n2) ÷ sqrt(n1·(N − n1)·n2·(N − n2))`) on packed bits, as the distance `1 − phi` (0 to 2). A row that is all 0 or all 1 has no defined correlation: its phi is 0 (distance 1). Elements must be `0` or `1` (number or numeric string), as in `jaccardBitset`. Returns `{ data, nBits, funDist, funDistIndex }`: `funDist(t1, t2)` takes two packed rows (for `WCluster.cluster` with `usePCA: false`), `funDistIndex(i, j)` takes two row indexes, numbers or numeric strings (for `pamMedoids` and `claraMedoids`). `data` holds the packed rows for `funDist` and is the function's own working copy (not duplicated): do not change it, the results of `funDist` and `funDistIndex` are not guaranteed afterwards.
- `jaccardBitset(rows)` (`src/jaccardBitset.mjs`): the Jaccard distance on packed bits; returns `{ data, funDist }` for `WCluster.cluster` with `usePCA: false`. `rows` is checked as in `phiBitset`: `invalid rows: must be an array`, `invalid rows[i]: must be an array` (an array or a typed array), `invalid rows[i]: must have the same length as rows[0]`, `invalid rows[i][j]: must be 0 or 1`.

The custom `funDist(t1, t2)` of `WCluster.cluster` (`mode: 'k-medoids'`, both values of `useMethod`) follows the same two rules: it must be symmetric (not checked, and the result is meaningless when it is not), and it must return a non-negative finite number, otherwise the promise is rejected with `invalid funDist(i, j): must return a non-negative finite number` (`i` and `j` are the indexes of the two rows; the returned value is never shown). If rounding can make your distance slightly negative (for example `1 - cosine`), return `Math.max(0, d)`. The sum of the distances of all pairs of rows must be finite too, otherwise the promise is rejected with `invalid funDist: must return distances whose sum is finite`; without a custom `funDist`, data so large that the Euclidean distance overflows are rejected with `invalid data: must give distances whose sum is finite`. At the other end, differences below about 1e-162 are lost when they are squared (the Euclidean distance becomes 0): scale such data before the call.

`mode: 'k-medoids'` computes the distance of every pair of rows, so its time grows with the square of the number of rows, and the default `useMethod: 'fasterPAM'` keeps them in a matrix of `8·n²` bytes (about 0.8 GB for 10,000 rows). For many rows use `mode: 'e-means'` or `claraMedoids`. `useMethod: 'simple'` needs a `kNumber` smaller than the number of rows; otherwise the promise is rejected with `invalid opt.kNumber: must be less than the number of data rows when opt.useMethod is 'simple'`.

Data with a single row: `kNumber` keeps its default `2` whatever the number of rows, so give `kNumber: 1` for `'k-means'` and `'k-medoids'` (the latter with the default `useMethod: 'fasterPAM'`); `'e-means'` uses the number of rows as the upper limit when `kNumber` is not given, so it needs no `kNumber`.

Data with a single column (any number of rows, every mode): `nCompNIPALS` keeps its default `2`, which is more than the one column, so give `nCompNIPALS: 1` or `usePCA: false`; otherwise the promise is rejected with `invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[1] of data`. `WCluster.PCA` of such data needs `nCompNIPALS: 1` as well.

The PCA (`WCluster.PCA`, and `WCluster.cluster` with `usePCA: true`, the default) accepts data with fewer independent columns than `nCompNIPALS`, for example the same quantity in two units, or few rows: the components beyond the rank are 0. A component counts as 0 when its sum of squares is at most `Number.EPSILON` (2.2e-16) times that of the centered and scaled data, that is, when its relative size is below about 1.5e-8. A column in which all rows are equal has no effect on the result. A column whose differences are too small to be squared (below about 1e-162) cannot be scaled and is rejected with `Cannot scale the dataset (standard deviation is zero at index …)`; multiply it by a constant first.

Why not the bundled k-medoids port (`src/k-medoids`, used by `WCluster.cluster`)? Its `pam_build` stops early when the gain is not positive (fewer than `k` medoids with duplicate points), and its `fastpam1` swaps on any negative change without a tolerance, so rounding noise can trigger a swap that does not change the total distance but does change the medoids and labels; it has no CLARA and no seeded sampling. The npm package `k-medoids` (1.0.8) starts from the first `k` distinct elements and takes each improving swap as soon as it finds one (no BUILD, no best swap), has no CLARA and rejects `k >= n`.

```alias
import pamMedoids from 'w-cluster/src/pamMedoids.mjs'
import claraMedoids from 'w-cluster/src/claraMedoids.mjs'
import phiBitset from 'w-cluster/src/phiBitset.mjs'

let xs = [0, 1, 2, 10, 11, 12]
console.log(pamMedoids(xs.length, (i, j) => Math.abs(xs[i] - xs[j]), 2))
// => { medoids: [ 1, 4 ], assign: [ 0, 0, 0, 1, 1, 1 ], cost: 4, iters: 1 }

let ys = [0, 1, 2, 10, 11, 12, 20, 21, 22]
let r = claraMedoids(ys.length, (i, j) => Math.abs(ys[i] - ys[j]), 3, { seed: 1, sampleSize: 7, nSamples: 3 })
console.log(r.medoids.slice().sort((a, b) => a - b), r.cost, r.sampleCosts, r.bestSample)
// => [ 1, 4, 7 ] 6 [ 7, 7, 6 ] 2

let { funDistIndex } = phiBitset([[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 1, 0]])
console.log(funDistIndex(0, 1), funDistIndex(0, 2), funDistIndex(0, 3))
// => 0 2 1
```

### In a browser(UMD module):

Add script for w-cluster.
```alias

<!-- for basic -->
<script src="https://yuda-lyu.github.io/w-cluster/dist/w-cluster.umd.js"></script>

<!-- for web workers -->
<script src="https://yuda-lyu.github.io/w-cluster/dist/w-cluster.wk.umd.js"></script>

```

## 用法

```alias
import WCluster from 'w-cluster'

let mat = [
    [1.0, 2.0, 3.0],
    [1.1, 2.1, 2.9],
    [8.0, 9.0, 9.5],
    [8.2, 9.1, 9.4],
]

//PCA: 保留前2個主成分
let rp = await WCluster.PCA(mat, { nCompNIPALS: 2 })
console.log(rp.length, rp[0].length)
// => 4 2

//K-Medoids分成2群, ginds為各群之列指標
let rc = await WCluster.cluster(mat, { mode: 'k-medoids', kNumber: 2, nCompNIPALS: 2 })
console.log(rc.ginds)
// => [ [ 2, 3 ], [ 0, 1 ] ]
```

## Breaking changes

#### Later than 1.0.119: `packBits` of strings and array-like objects, unusual `length` values
Plain arrays and typed arrays give the same results as before, bit for bit. What changes:
- **`packBits(v)`** accepts only an array or a typed array, like the rows of `jaccardBitset`; anything else is rejected with `invalid v: must be an array`. Before, a string such as `'0101'` and an object with a `length` were read element by element. What to do: give an array (`[...'0101']`, `Array.from(obj)`).
- **A `Proxy` of an array whose `length` is less than the number of elements it holds** is rejected like something that is not an array (`data is not eff. array`, `invalid rows: must be an array`, `invalid data[i]: must be an array`, `invalid rows[i]: must be an array`, `invalid v: must be an array`), and so is one that throws when the property descriptor of `length` is read. Before, the rows or cells after that `length` were left out without any error.
- **A row that is not an array but carries the tag `Array`** (its own `Symbol.toStringTag`) is rejected with `invalid data[i]: must be an array` or `invalid rows[i]: must be an array`. Before, it was read like an array.
- **A typed array with its own `length` property** is read with its real length; before, the property was used.

#### Later than 1.0.118: invalid data with `useMethod: 'simple'`
- **`mode: 'k-medoids'` with `useMethod: 'simple'`**: when `data` is invalid (for example `[null]`), the promise is now rejected with the message about `data`, the same one as with the default `useMethod: 'fasterPAM'` (for `[null]`: `invalid data[0]: must be an array`). Before, when the number of rows was not more than `kNumber` (default 2), the message was `invalid opt.kNumber: must be less than the number of data rows when opt.useMethod is 'simple'`, even when `kNumber` was not given. Valid data give the same results and the same messages as before. What to do: nothing, unless you compare the message.

#### Later than 1.0.117: PCA of dependent columns, distances whose sum overflows, small `nEpochs`, unusual arrays
For data whose columns are independent (every requested component carries variance) and whose distances are finite, nothing changes: `keys`, `ginds`, `gmat`, `gltdt` and the result of `WCluster.PCA` are bit-identical. What changes:
- **PCA (`WCluster.PCA`, and `WCluster.cluster` with `usePCA: true`, the default) of data with fewer independent columns than `nCompNIPALS`**, such as metres and centimetres, °C and °F, a column and its negative, or as few rows as components: the components beyond the rank are now 0. Before, they were `NaN` or rounding noise as large as a real component, so `'k-medoids'` returned wrong groups without any error, `'k-means'` failed with `Row index out of range` and `'e-means'` with `invalid data[i][j]: must be a valid number`. When `nCompNIPALS` is not less than the number of independent columns, the PCA only rotates the standardized data (each column minus its mean, divided by its standard deviation), so the groups are those of the standardized data with `usePCA: false`. They can differ from those of the original data with `usePCA: false`, because standardizing gives every column the same weight. Even against the standardized data two modes can differ in some cases: `'k-medoids'` when rounding decides between two equally good swaps, and `'e-means'` when `unusedThreshold` is above 0 (its default depends on the dimension after the PCA, so give it explicitly to compare). What to do: nothing; group such data again if you kept results of the default settings.
- **PCA of columns that are exactly uncorrelated** (for example a full grid of two or more variables), or of a constant first column with `scale: false`: now gives the components (taken from the SVD of the same library when its NIPALS cannot go on). Before, the later components were `NaN`, with the same consequences as above.
- **PCA of data with a column in which all rows are equal** (such as the same year in every row) now ignores that column. Before, with `scale: true` (the default), it was rejected with `Cannot scale the dataset (standard deviation is zero at index …)`. What to do: nothing; you no longer need to leave the column out.
- **PCA of a single row, or of rows that are all equal,** is all 0 (before, `NaN` or the rejection above), so a single row with `kNumber: 1` can be clustered with `usePCA` true in every mode (a single row with a single column also needs `nCompNIPALS: 1`).
- **PCA of data whose variance exceeds the floating-point range** (differences above about 1e154) is rejected with `invalid data: must have a finite variance for PCA`. Before, the result was `NaN`. What to do: scale such data before the call.
- **`mode: 'k-medoids'`, both values of `useMethod`**: when the sum of the distances of all pairs of rows is not finite, the promise is rejected, with `invalid funDist: must return distances whose sum is finite` for a custom `funDist` and with `invalid data: must give distances whose sum is finite` otherwise. Before, a worse medoid could be taken and the groups were wrong without any error. What to do: return smaller distances (do not use values near 1.8e308 for "no distance"), or scale the data. With `useMethod: 'simple'` the custom `funDist` is called once more for every pair, for this check.
- **`mode: 'k-medoids'` with `useMethod: 'simple'` and a `kNumber` equal to the number of rows** is rejected with an `Error` whose message is `invalid opt.kNumber: must be less than the number of data rows when opt.useMethod is 'simple'`. Before, the promise was rejected with a string of the underlying package, so `err.message` was `undefined`.
- **`mode: 'e-means'`, an `nEpochs` so small that it rounds to no row at all** now visits one row (one update). Before, there was no update and the result was the assignment to the random initial centroids.
- **`jaccardBitset`, `phiBitset`**: the `length` of `rows` and of each row is read once and must be a valid array length, otherwise `invalid rows: must be an array` or `invalid rows[i]: must be an array` (`packBits`: `invalid v: must be an array`). This is only visible with a `Proxy` or an array-like object.
- **`data` and `rows` are recognised with `Array.isArray`** in `WCluster.cluster`, `WCluster.PCA`, `jaccardBitset` and `phiBitset`: a real array with its own `Symbol.toStringTag` is accepted everywhere, and an object that only carries the tag `Array` is rejected everywhere. Before, the functions differed.
- **A getter or `Proxy` that throws while the data are read** now gives the fixed message of that position (for example `invalid data[1]: must be an array`, `invalid data[1][0]: must be a valid number`, `data is not of the same type`); in an array of objects the column is left out. Before, the error of the getter came out.

#### Later than 1.0.116: `funDist` results, the limits of `'e-means'`, messages of `data`, rows of `jaccardBitset`
No valid input changes its result: `keys`, `ginds`, `gmat` and `gltdt` are bit-identical. What changes:
- **`WCluster.cluster`, custom `funDist` (`mode: 'k-medoids'`, both values of `useMethod`)**: each returned distance must be a non-negative finite number, otherwise the promise is rejected with `invalid funDist(i, j): must return a non-negative finite number` (`i` and `j` are row indexes), as in `pamMedoids` and `claraMedoids`. Before, `NaN`, `undefined`, `Infinity` and negative numbers were stored and gave groups without any error, a numeric string was converted, and a `BigInt` failed with a native message. What to do: return a number; if rounding can give a tiny negative value (for example `1 - cosine`), return `Math.max(0, d)`; do not mark "no distance" with `Infinity`, use a large finite number.
- **`mode: 'e-means'`, the limit of `1e100` for the absolute value of a cell** is now checked on the cells you give, before the PCA, with `usePCA` true or false: `invalid data[i][j]: must be a valid number with absolute value at most 1e100` (for an array of objects, `j` is the position of the column in `keys`). Before, with `usePCA: true` (the default) only the output of the PCA was checked, so larger cells were accepted. What to do: scale such data before the call. The other modes have no such limit, as before.
- **`mode: 'e-means'`, the size of the data**: more than 4294967295 cells (rows × dimensions, after the PCA when `usePCA` is true) is rejected with `invalid data: must have at most 4294967295 cells`, whatever the memory of the machine. Before, the only limit was whether the memory could be allocated; data within the new limit that cannot be allocated is still rejected with `invalid data: must be small enough to be processed in memory`. What to do: give fewer rows or fewer dimensions.
- **Messages for rows that are not usable** now name the row or the reason, for a single row too (these inputs were rejected before as well, only the message differs):
  - an array of objects with an empty object (or one that only inherits its keys): `data has no effective numeric column` (before, `data is not of the same type`, or `data is not eff. array` for `[{}]`);
  - a matrix with an empty row or an invalid single cell, such as `[[]]`, `[[null]]`, `[[1], ['']]`: `invalid data[0]: must be a non-empty array`, `invalid data[i]: must have the same length as data[0]`, `invalid data[i][j]: must be a valid number` (before, `data is not of the same type` or `data is not eff. array`);
  - a single row that is neither an array nor an object, such as `[null]`, `[NaN]`, `['']`, `[5]`: `invalid data[0]: must be an array` (before, `data is not eff. array` or `data is not of the same type`). `data is not eff. array` now only means that `data` is not an array or has no rows. What to do: adjust code that compares these messages.
- **`WCluster.cluster` takes the rows at the time of the call**: replacing, removing or adding rows of the outer array while the promise is pending no longer changes `gltdt` (before, `gltdt` could hold rows that did not belong to `ginds` and `gmat`). `gltdt` still holds your own rows (the same references, not copies).
- **`jaccardBitset(rows)`** checks the shape of the rows like `phiBitset`: `invalid rows: must be an array`, `invalid rows[i]: must be an array` (an array or a typed array), `invalid rows[i]: must have the same length as rows[0]`. Before, a string row such as `'0101'` and an array-like object were read, and rows of different lengths gave distances in which the missing bits counted as 0. What to do: split a string into an array (`[...'0101']`) and give rows of equal length.
- `opt.debug` and `opt.funLog` are read after the other keys (in `WCluster.cluster`: after `mode`, `kNumber`, `usePCA`, `nCompNIPALS`, `funDist` and `useMethod`); this is only visible with getters on `opt`.

#### 1.0.116 or earlier: a matrix is checked and converted at one entry (`WCluster.cluster` with an array of arrays, `WCluster.PCA`)
`WCluster.cluster` (matrix, i.e. an array of arrays) and `WCluster.PCA` now read the numbers with the same function, so the same input gives the same result or the same message in all three modes (`'k-medoids'`, `'k-means'`, `'e-means'`) and with `usePCA` true or false:
- **Every cell must be a valid number**: a finite number, or a decimal number string such as `'12.5'`, `' 7 '`, `'1e3'` (wsemi `isenum`); it is converted with `Number` once and only the converted value is used (`gmat` holds numbers; with `usePCA: false` the custom `funDist` is called with the converted rows). `null`, `undefined`, booleans, `NaN`, `±Infinity`, `'0x10'`, `'Infinity'` and marker strings such as `'-'` are rejected with `invalid data[i][j]: must be a valid number` (the position only, never the value).
- **Every row must be a non-empty array (`WCluster.PCA` also reads a typed array) with the length of `data[0]`**, otherwise the promise is rejected with `invalid data[i]: must have the same length as data[0]` (`invalid data[0]: must be a non-empty array`, `invalid data[i]: must be an array`). The input is never rewritten, and `gltdt` holds your own rows (the same references).
- Before, only `'e-means'` checked the cells, and the other cases depended on the path: with `usePCA: false`, `'k-medoids'` clustered whatever it got (`'-'`, `NaN`, `null`, short or long rows gave distances that were silently wrong, numeric strings were handed on as strings and returned as strings in `gmat`), `'k-means'` failed with a message of the underlying library (`Input data contains non-numeric values`, `Row index out of range`, `Inconsistent array dimensions`); with `usePCA: true`, `'-'`, `null`, numeric strings and rows of different lengths failed with the messages of the PCA library, while `NaN` and `Infinity` were clustered (`'k-medoids'`) or failed with `Row index out of range` (`'k-means'`).
- Unchanged: the result for a matrix of finite numbers is bit-identical (including `-0`); packed rows (`phiBitset`, `jaccardBitset`: arrays of 32-bit numbers) work as before; `'e-means'` keeps its upper limit of `1e100` for the absolute value of a cell (`invalid data[i][j]: must be a valid number with absolute value at most 1e100`). Not a new check (and changed later than 1.0.117, see above): with `usePCA: true` (and `scale` on) the PCA library itself rejects a column in which all rows are equal with `Cannot scale the dataset (standard deviation is zero at index …)`, for numbers as well as for numeric strings.
- `nCompNIPALS` larger than the dimension of the data is now rejected with the fixed message `invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[D] of data` (`D` is the dimension; before, `nCompNIPALS[N] is more than the dimension[D] of data` with the given value `N`).

#### 1.0.116 or earlier: `mode`, `usePCA` and `funDist` are checked strictly (`WCluster.cluster`)
Like `kNumber` and `seed`, these keys decide which algorithm runs, whether the data are reduced and which distance is used, so a value that is given but invalid is now **rejected** instead of silently replaced by the default (`undefined` and `null` still mean "not given" and take the default):
- `mode`: `invalid opt.mode: must be one of 'k-medoids', 'k-means', 'e-means'` (before, any other value, a typo such as `'kmeans'` included, ran `'k-medoids'`).
- `usePCA`: `invalid opt.usePCA: must be a boolean` (before, anything that was not a boolean was read as `true`, for example the string `'false'`).
- `funDist`: `invalid opt.funDist: must be a function` in every mode (before, a value that was not a function was ignored and the Euclidean distance was used); it still only takes effect for `mode: 'k-medoids'`.
- A getter that throws on one of these keys also rejects (with the same fixed message); the messages never contain the given value.

#### 1.0.116 or earlier: columns of object rows (`WCluster.cluster`) and the bits of `jaccardBitset`
When `data` is an array of objects, the clustered columns are now picked and read like this (the same for `'k-medoids'`, `'k-means'` and `'e-means'`, with `usePCA` true or false):
- **An effective column is a column that every row has (own enumerable key) and whose value in every row is a valid number**: a finite number, or a decimal number string such as `'12.5'`, `' 7 '`, `'1e3'` (wsemi `isenum`). A valid value is converted with `Number` and only the converted value is used; before, a numeric string was handed on as a string, so `'k-means'` and (with the default `usePCA: true`) every mode failed with `Input data contains non-numeric values`, while `'k-medoids'` and `'e-means'` with `usePCA: false` worked on the coerced values and returned strings in `gmat`. `'0x10'`, `'Infinity'`, `Infinity`, `'1e400'` and `'1e-400'` are not valid numbers: such a column is skipped (before, it was clustered and the distances became `NaN` or wrong).
- **A column is skipped as a whole** when any row lacks it or holds a value that is not a valid number (`null`, `undefined`, a boolean, `NaN`, a marker string such as `'-'`, ...). Before, the decision depended on the row the bad value was in: a `'-'` in the first row kept the column (and the string was clustered), a `'-'` in a later row dropped it.
- **Rows that do not all have the same columns** are no longer a problem: only the columns that every row has are used, and each row's values are read in the same column order. Before, a column that some rows lacked was kept, so rows lacking different columns (same count) were silently mis-aligned and rows lacking a different number of columns made the call fail with `Inconsistent array dimensions`.
- **A column named `length` works** (before, a row whose `length` was a non-negative integer was walked like an array: `'k-medoids'` returned an empty `keys` and meaningless groups without any error, `'k-means'` failed with `Argument out of range` and `'e-means'` with `invalid data[0]: must be a non-empty array`).
- **No effective column at all** now rejects with `data has no effective numeric column` (before, `'k-medoids'` with `usePCA: false` clustered empty vectors without error).
- Unchanged: the result for valid numeric input (columns that are finite numbers in every row, other columns holding non-numeric values in every row) is bit-identical; the order of `keys` (integer-like names first in ascending order, then the order of the first row) and `gltdt` are unchanged. A matrix (array of arrays) is checked at its own entry, see the section on a matrix above.
- `kNumber` and `seed` are read with wsemi `getOptReader` `rd.strictInt` (same checks and messages as before); the only difference is that a `seed` of `-0` or `'-0'` is now `0` (the result is the same).

`jaccardBitset(rows)` (`src/jaccardBitset.mjs`) now decides each bit as a number: an element must be `0` or `1`, as a number or a numeric string (`0`, `1`, `'0'`, `'1'`, `' 1 '`, `'1.0'`; converted with `Number`). Before, any truthy element was a 1 bit, so the string `'0'` was a 1 bit and `[['0','1'],['1','0']]` had distance 0 instead of 1. Booleans are not numbers (`true`/`false` are not read as 1/0) and every other value (`null`, `undefined`, `NaN`, `2`, `0.5`, `'x'`, `''`, ...) is rejected with `invalid rows[i][j]: must be 0 or 1` (the message never contains the value); before, booleans and any other truthy value were accepted as a 1 bit and any other falsy value as a 0 bit. The result for rows of `0`/`1` numbers is bit-identical.

#### 1.0.116 or earlier: `nCompNIPALS` (`WCluster.PCA`, `WCluster.cluster` with `usePCA: true`)
`nCompNIPALS` (the number of dimensions kept by the PCA) is now read as a **positive integer** (a number or a numeric string, converted with `Number` before use) with wsemi `getOptReader` `rd.int`, like the other keys that are not checked strictly: a given but invalid value is treated as not given and replaced by the default `2`, without an error (with `opt.debug: true` a fixed-wording warning `invalid opt.nCompNIPALS: must be a positive integer, using default 2` is reported through `opt.funLog` or `console.warn`, never containing the value). Before, the value was only checked with `isnum` and then rounded with `cint` and handed to `ml-pca` as it was:
- `0`, `-1`, `-2` and other non-positive numbers (also `'0'`, `'-1'`) made the call fail with the native messages of the underlying library (`Submatrix indices are out of range`, `First argument must be a positive number or an array`); now the default `2` is used.
- A non-integer was silently rounded (`1.5` and `'1.5'` gave 2 dimensions, `2.9` gave 3, `0.5` gave 1, `3.1` gave 3); now it is not valid and the default `2` is used (so `2.9` now gives 2 dimensions, `3.1` and `0.5` too).
- `Infinity` and `'Infinity'` failed with `nCompNIPALS[1.7976931348623157e+308] is more than the dimension[…] of data`; a hexadecimal, binary or octal string such as `'0x3'` was read as a number (3); now all of them are not valid and the default `2` is used.
- Unchanged: a valid positive integer, as a number or a numeric string (`3`, `'3'`, `' 3 '`, `'+3'`, `'3.0'`), gives the same result bit for bit; a valid value larger than the number of dimensions of the data (for example `5` for 4 columns) is still rejected, now with `invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[4] of data` (the message used to be `nCompNIPALS[5] is more than the dimension[4] of data`; the upper limit depends on the data, not on `opt`, and it is not replaced by the default); the default `2` and `null`/`undefined` as "not given" are unchanged.

#### 1.0.116 or earlier: how `opt` is read and checked (`WCluster.cluster`, `WCluster.PCA`)
Every key of `opt` is now read with wsemi `getOptReader` (the state of `opt` itself is judged by it, there are no hand-written type checks): only the **own properties of a plain object** (prototype `Object.prototype` or `null`, the `Object.prototype` of another realm included) are read, **each key once**. `undefined` and `null` mean "not given".
- **`kNumber` and `seed` are now checked strictly (given but invalid is rejected, no longer replaced by a default).**
  - `kNumber` fixes the number of clusters: it must be an integer (number or numeric string) from 1 to the number of data rows, otherwise the promise is rejected with `invalid opt.kNumber: must be an integer from 1 to the number of data rows`. Before, `mode: 'e-means'` silently replaced every invalid value by 2, and `'k-means'`/`'k-medoids'` rounded `3.7` to 4, read `'0x3'` as 3, replaced `'x'` or `true` by 2 and failed with the message of the underlying library for a value that was too large or not positive.
  - `seed` fixes reproducibility (`mode: 'k-means'` or `'e-means'`; `'k-medoids'` does not use it and does not read it): it must be a safe integer (number or numeric string, converted before use), otherwise the promise is rejected with `invalid opt.seed: must be a safe integer`. Before, `'e-means'` silently fell back to a random start, and `'k-means'` handed the value to the underlying library as it was (a numeric string such as `'7'` or `NaN` made it fail with the library's own message).
  - The messages never contain the given value.
- **`WCluster.cluster` rejects an `opt` that is not a plain object** (an array, a function, a class instance, a `Date`, an object that only inherits its keys, a revoked `Proxy`, a `Proxy` whose `getPrototypeOf` trap throws, a string or a number, ...) with `invalid opt: must be a readable object`. Before, the keys of such an object were read as they were (and a revoked `Proxy` made the call fail with the native `TypeError`). `undefined` and `null` are still accepted as "not given".
- **`WCluster.PCA` treats an `opt` that is not a plain object as not given** (every key takes its default, no error), because it has no key that must be checked strictly.
- `mode`, `usePCA` and `funDist` are checked strictly as well (see the section on them above, given but invalid is rejected).
- The other keys (`useMethod`, `scale` and the e-means options; `nCompNIPALS` too, see the section above for its own check) keep their defaults (an unexpected value is treated as not given). New: a key whose getter throws is treated as not given instead of making the call reject, and a key that is only inherited (for example added to `Object.prototype`) is no longer read.
- **`opt.debug` / `opt.funLog` (new):** when `opt.debug` is exactly `true`, every key that was given an unexpected value is reported once per process through `opt.funLog(message, { fn, reason, key })` (or `console.warn` when no `funLog` is given); the message only names the function, the key, the expected kind and the default used, never the value. `WCluster.cluster` forwards `debug` and `funLog` to the e-means option parser.
- Unchanged: the result for every valid input.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-cluster/global.html).
