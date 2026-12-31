// CLARA(Clustering LARge Applications; Kaufman & Rousseeuw 1990)之 k-medoids: 自 n 個點抽數組樣本, 各組以 PAM(pamMedoids 之 BUILD + SWAP)求中心,
// 再把全體指派到最近之中心, 取全體之總距離最小之一組。距離方陣只建於樣本(sampleSize²), 適用於 n 大而 PAM 之 n² 方陣過大者。
//
// 抽樣:
//   第 1 組: 由 0 ~ n-1 不重複抽 sampleSize 個(部分 Fisher–Yates: 第 i 次 j = i + floor(r·(n − i)), 交換 i、j)。
//   第 2 組起: 當下最佳之中心 + 0 ~ n-1 之隨機排列(Fisher–Yates 全排)中略過中心之前若干個, 補足 sampleSize 個(Kaufman & Rousseeuw 之作法: 樣本含當下最佳之中心)。
//   亂數: opt.seed 給定時以 mulberry32(makeRng, 與本套件之 e-means 同一產生器)之 32 位元輸出 ÷ 2^32 為 [0, 1) 之均勻數 r, 可重現; 未給則用 Math.random(不可重現)。
// 指派: 各點歸於距離最近之中心(中心自身記 0, 同距取中心於 medoids 之位置小者); 總距離最小者勝(嚴格較小, 同分取先抽到者)。
// sampleSize ≥ n 時每組皆為全體之一個排列, 結果即全體之 PAM(點之次序不同, 同分時之取捨可能不同)。
//
// 注意:
//   1) funDist(i, j) 只以 i ≠ j 呼叫(i、j 為原始索引)。距離須對稱: 不檢查, 不對稱時結果無意義。回傳須為非負之有限數(number), 否則拋錯。
//   2) 每組之距離方陣占 8·sampleSize² 位元組(sampleSize = 3,000 約 72 MB); 指派全體需 n·k 次 funDist。


import getOptReader from 'wsemi/src/getOptReader.mjs'
import { makeRng } from './WClusterUtil.mjs'
import { pamCore, distMatrixOf, distOf, checkN, checkFunDist, checkK, readPamOpt, MSG_SUM } from './pamMedoids.mjs'


//sampleWithout, 由 [0, n) 不重複抽 m 個(部分 Fisher–Yates; m = n 時為全排列)
function sampleWithout(n, m, rand) {
    let a = new Int32Array(n)
    for (let i = 0; i < n; i++) {
        a[i] = i
    }
    for (let i = 0; i < m; i++) {
        let j = i + Math.floor(rand() * (n - i))
        let t = a[i]
        a[i] = a[j]
        a[j] = t
    }
    return a.slice(0, m)
}


//assignAll, 全體各點指派到最近之中心(中心自身記 0; 同距取 meds 之位置小者); 回傳 { assign(Int32Array), cost }
function assignAll(n, meds, funDist) {
    let assign = new Int32Array(n)
    let cost = 0
    for (let a = 0; a < n; a++) {
        let b = Infinity
        let bi = -1
        for (let i = 0; i < meds.length; i++) {
            let d = a === meds[i] ? 0 : distOf(funDist, a, meds[i])
            if (d < b) {
                b = d
                bi = i
            }
        }
        assign[a] = bi
        cost += b
    }
    if (cost === Infinity) { //全體之距離和溢位, 各組無法比較
        throw new Error(MSG_SUM)
    }
    return { assign, cost }
}


//uniformOf, [0, 1) 之均勻數之產生器: seed 為 null(未給)用 Math.random; 否則為 mulberry32 之 32 位元輸出 ÷ 2^32(此式固定: 改之即改同一 seed 之分群結果)
function uniformOf(seed) {
    if (seed === null) {
        return Math.random
    }
    let rng = makeRng(seed)
    return () => rng.u32() / 4294967296
}


/**
 * CLARA(抽樣版之 k-medoids):抽 nSamples 組各 sampleSize 個點之樣本(第 2 組起含當下最佳之中心)，各組以 PAM(BUILD + SWAP)求中心，再把全體指派到最近之中心，取全體之總距離最小之一組
 *
 * @param {Integer} n 輸入點數，須為正整數(數字或數字字串)
 * @param {Function} funDist 輸入距離函數 funDist(i, j)，i、j 為 0 至 n-1 之相異整數，回傳兩點之距離；須對稱(不檢查，不對稱時結果無意義)；須為非負之有限數，否則拋錯；各點至自身之距離恆為 0
 * @param {Integer} k 輸入中心數，須為 1 至 n 之整數(數字或數字字串)
 * @param {Object} [opt={}] 輸入設定物件，須為一般物件；因含嚴格鍵 seed，非一般物件拒收
 * @param {Integer} [opt.seed] 輸入亂數種子，須為安全整數(數字或數字字串)，給定則結果可重現；給了而無效即拒(決定可重現性)；未給則用 Math.random
 * @param {Integer} [opt.nSamples=5] 輸入樣本組數，須為正整數，無效者取預設
 * @param {Integer} [opt.sampleSize] 輸入每組樣本之點數，須為不小於 k 之整數(大於 n 者取 n)，無效者取預設 40 + 2k(Kaufman & Rousseeuw)
 * @param {Integer} [opt.maxIter=100000] 輸入各組 SWAP 之輪數上限，須為非負整數，無效者取預設
 * @param {Number} [opt.tol=1e-12] 輸入各組 SWAP 之停止之容許值，須為非負數，無效者取預設
 * @param {Boolean} [opt.debug=false] 輸入是否於一般選項無效時輸出警告，須恰為 true 才生效
 * @param {Function} [opt.funLog=null] 輸入警告之輸出函數，未給則用 console.warn
 * @returns {Object} 回傳 { medoids, assign, cost, bestSample, sampleCosts, iters }：medoids 為最佳一組之各中心之點索引陣列(長度 k)；assign 為全體各點所屬之中心於 medoids 之位置(0 至 k-1)之陣列；cost 為全體各點至其中心之距離和；bestSample 為最佳一組之序號(0 起)；sampleCosts 為各組之全體總距離之陣列；iters 為各組 SWAP 之交換次數之陣列
 * @throws {Error} n 無效拋 invalid n: must be a positive integer；funDist 非函數拋 invalid funDist: must be a function；k 無效拋 invalid k: must be an integer from 1 to n；opt 非一般物件拋 invalid opt: must be a readable object；seed 無效拋 invalid opt.seed: must be a safe integer；funDist 之回傳非非負之有限數拋 invalid funDist(i, j): must return a non-negative finite number(i、j 為索引)；全體(或樣本內各點)之距離和超過浮點可表示範圍拋 invalid funDist: must return distances whose sum is finite；訊息皆不含輸入值
 * @example
 *
 * let xs = [0, 1, 2, 10, 11, 12, 20, 21, 22]
 * let r = claraMedoids(xs.length, (i, j) => Math.abs(xs[i] - xs[j]), 3, { seed: 1, sampleSize: 7, nSamples: 3 })
 * console.log(r.medoids.slice().sort((a, b) => a - b), r.cost, r.sampleCosts, r.bestSample)
 * // => [ 1, 4, 7 ] 6 [ 7, 7, 6 ] 2
 *
 */
function claraMedoids(n, funDist, k, opt = {}) {
    n = checkN(n)
    checkFunDist(funDist)
    k = checkK(k, n)
    let rd = getOptReader('w-cluster claraMedoids', opt, { keys: ['seed', 'nSamples', 'sampleSize', 'maxIter', 'tol'] }) //keys: 全部業務鍵先於debug、funLog讀取(規格V11)
    let seed = rd.strictInt('seed', null, {}, 'a safe integer')
    let nSamples = rd.int('nSamples', 5, { min: 1 }, 'a positive integer')
    let sampleSize = rd.int('sampleSize', 40 + 2 * k, { min: k }, 'an integer not smaller than k')
    let { maxIter, tol } = readPamOpt(rd)

    let rand = uniformOf(seed)

    let size = Math.min(sampleSize, n)
    let best = null
    let sampleCosts = []
    let iters = []
    for (let t = 0; t < nSamples; t++) {
        let pick
        if (best === null) {
            pick = Array.from(sampleWithout(n, size, rand))
        }
        else {
            let inSet = new Set(best.meds)
            pick = best.meds.slice()
            let rest = sampleWithout(n, n, rand)
            for (let q = 0; q < rest.length && pick.length < size; q++) {
                if (!inSet.has(rest[q])) {
                    pick.push(rest[q])
                }
            }
        }
        let D = distMatrixOf(pick, funDist)
        let r = pamCore(D, size, k, maxIter, tol)
        iters.push(r.iters)
        let meds = r.med.map((m) => pick[m])
        let full = assignAll(n, meds, funDist)
        sampleCosts.push(full.cost)
        if (best === null || full.cost < best.cost) {
            best = { meds, assign: full.assign, cost: full.cost, sample: t }
        }
    }
    return { medoids: best.meds.slice(), assign: Array.from(best.assign), cost: best.cost, bestSample: best.sample, sampleCosts, iters }
}


export { claraMedoids, sampleWithout, assignAll, uniformOf }
export default claraMedoids
