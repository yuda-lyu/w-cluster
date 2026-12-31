// PAM(Partitioning Around Medoids; Kaufman & Rousseeuw 1990 之 BUILD + SWAP)之 k-medoids, 以距離函數 funDist(i, j) 給點與點之距離。
//
// 定義: 於 n 個點中選 k 個中心(medoids), 使各點至其最近之中心之距離之總和(cost)最小; PAM 為此組合最佳化之貪婪起始(BUILD)+ 交換下降(SWAP)之區域最佳解。
// 演算法:
//   BUILD: 第 1 個中心 = 至其餘各點之距離和最小者; 其後每次加入使總距離降最多者(增益 = Σ max(0, 各點至現有中心之最近距離 − 至候選之距離)), 直到 k 個(恰為 k 個, 增益為 0 亦照加, 不提前停)。
//   SWAP: 每輪試遍全部〔中心, 非中心〕之交換, 取總距離降最多之一組(以 FastPAM1〔Schubert & Rousseeuw 2019〕之最近 / 次近距離一次算出某非中心換入各中心之變化),
//         降幅 ≤ tol(預設 1e-12)即停; 每次交換後重算各點之最近與次近之中心。
//   同分: BUILD 與 SWAP 皆取序號小者(先到者); 各點歸於距離最近之中心, 同距取中心於 medoids 之位置小者。
// 與套件內附之 k-medoids(src/k-medoids, rust-kmedoids 之移植)之差異(故另寫, 見 sgud/rule/rulebook.md R-KM-01):
//   1) 內附之 pam_build 於增益 ≤ 0 時提前停(重複點多時中心少於 k 個); 本函數恆為 k 個。
//   2) 內附之 fastpam1 交換之條件為「變化 < 0」(無容許值), 浮點之捨入可使總距離不變之一組交換被算為微負而照換, 中心集合與分群因此不同
//      (以合成之 0/1 列之 phi 距離可重現: 總距離變化恰為 0 之交換); 本函數以容許值 tol 停止。
//
// 注意:
//   1) funDist(i, j) 只以 i ≠ j 呼叫(各點至自身之距離恆為 0), 每對只算一次(i < j, 結果同時作為 (j, i) 之距離), 故距離須對稱: 不檢查, 不對稱時結果無意義。回傳須為非負之有限數(number), 否則拋錯。
//   2) 距離方陣占 8·n² 位元組(n = 3,000 約 72 MB), 大資料請用 claraMedoids(抽樣版)。
//   3) tol 為絕對量: 距離之尺度遠大於 1 時, 浮點之捨入可能大於預設之 1e-12, 可依尺度給較大之 tol。
//   4) 上列「同分」指浮點值恰相等(整數距離時即數學上之同分); 數學上相等而捨入不同者依其浮點值大小。
//   5) 重複點(互相距離 0)使相異位置少於 k 時, 位置靠後之中心可能沒有任何點歸屬(各點歸於位置小者)。
//   6) 各點之距離和超過浮點可表示範圍(Infinity)時無法比較, 拋 invalid funDist: must return distances whose sum is finite。


import iseint from 'wsemi/src/iseint.mjs'
import chkValue from 'wsemi/src/chkValue.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'


//檢查之共用: n 為正整數(數字或數字字串, 轉值後使用)
function checkN(n) {
    let r = chkValue(n, 'N2', 'n', { int: true, min: 1 })
    if (!r.ok) {
        throw new Error(r.msg)
    }
    return Number(r.v)
}


//檢查之共用: funDist 為函數
function checkFunDist(funDist) {
    let r = chkValue(funDist, 'F1', 'funDist')
    if (!r.ok) {
        throw new Error(r.msg)
    }
}


//檢查之共用: k 為 1 ~ n 之整數(數字或數字字串, 轉值後使用)
function checkK(k, n) {
    if (!iseint(k, { min: 1, max: n })) {
        throw new Error('invalid k: must be an integer from 1 to n')
    }
    return Number(k)
}


//checkDist, 檢查使用者之距離函數對第 a、b 點之回傳值 v 為非負之有限數, 通過則原值回傳(訊息只帶索引, 不帶回傳值)
//  使用者之 funDist 之全部呼叫處共用本判準與訊息: distOf(pamMedoids、claraMedoids)、WClusterMat 之兩種 k-medoids 後端
function checkDist(v, a, b) {
    if (typeof v !== 'number' || !(v >= 0) || v === Infinity) {
        throw new Error(`invalid funDist(${a}, ${b}): must return a non-negative finite number`)
    }
    return v
}


//distOf, 呼叫 funDist(a, b) 並檢查其回傳值
function distOf(funDist, a, b) {
    return checkDist(funDist(a, b), a, b)
}


//距離和溢位(Infinity)之訊息(無法比較各候選, 不得靜默輸出)
const MSG_SUM = 'invalid funDist: must return distances whose sum is finite'


//distMatrixOf, 點集 ids(原始索引)之距離方陣(Float64Array, 列優先, 對角為 0; 每對只算一次)
function distMatrixOf(ids, funDist) {
    let m = ids.length
    let D = new Float64Array(m * m)
    for (let a = 0; a < m; a++) {
        for (let b = a + 1; b < m; b++) {
            let v = distOf(funDist, ids[a], ids[b])
            D[a * m + b] = v
            D[b * m + a] = v
        }
    }
    return D
}


//pamBuild, BUILD(貪婪; 同分取序號小者; 恰取 k 個)
function pamBuild(D, n, k) {
    let med = []
    let isMed = new Uint8Array(n)
    let best = -1
    let bestV = Infinity
    for (let i = 0; i < n; i++) {
        let s = 0
        for (let j = 0; j < n; j++) {
            s += D[i * n + j]
        }
        if (s < bestV) {
            bestV = s
            best = i
        }
    }
    if (best < 0) { //各點之距離和皆溢位; 最小者有限時, 其後之增益、降幅與總距離皆不大於它, 不致溢位
        throw new Error(MSG_SUM)
    }
    med.push(best)
    isMed[best] = 1
    let dn = new Float64Array(n)
    for (let j = 0; j < n; j++) {
        dn[j] = D[best * n + j]
    }
    for (let t = 1; t < k; t++) { //第 2 ~ k 個中心(次數固定, 不以中心數為迴圈條件)
        let bi = -1
        let bg = -Infinity
        for (let i = 0; i < n; i++) {
            if (isMed[i]) {
                continue
            }
            let g = 0
            for (let j = 0; j < n; j++) {
                let d = dn[j] - D[i * n + j]
                if (d > 0) {
                    g += d
                }
            }
            if (g > bg) {
                bg = g
                bi = i
            }
        }
        med.push(bi)
        isMed[bi] = 1
        for (let j = 0; j < n; j++) {
            let d = D[bi * n + j]
            if (d < dn[j]) {
                dn[j] = d
            }
        }
    }
    return med
}


//nearestTwo, 各點之最近之中心(於 med 之位置; 同距取位置小者)、最近與次近之距離
function nearestTwo(D, n, med) {
    let k = med.length
    let nn = new Int32Array(n)
    let dn = new Float64Array(n)
    let ds = new Float64Array(n)
    for (let o = 0; o < n; o++) {
        let b1 = Infinity
        let b2 = Infinity
        let i1 = -1
        for (let i = 0; i < k; i++) {
            let d = D[o * n + med[i]]
            if (d < b1) {
                b2 = b1
                b1 = d
                i1 = i
            }
            else if (d < b2) {
                b2 = d
            }
        }
        nn[o] = i1
        dn[o] = b1
        ds[o] = b2
    }
    return { nn, dn, ds }
}


//pamSwap, SWAP(每輪取全部〔中心, 非中心〕中使總距離降最多之交換; FastPAM1 之求法; 降幅 ≤ tol 即停; 同分取非中心之序號小者、再取中心之位置小者)
function pamSwap(D, n, med0, maxIter, tol) {
    let med = med0.slice()
    let k = med.length
    let isMed = new Uint8Array(n)
    for (let m of med) {
        isMed[m] = 1
    }
    let { nn, dn, ds } = nearestTwo(D, n, med)
    let deltas = new Float64Array(k)
    let iters = 0
    for (; iters < maxIter; iters++) {
        let bestD = 0
        let bi = -1
        let bc = -1
        for (let c = 0; c < n; c++) {
            if (isMed[c]) {
                continue
            }
            deltas.fill(0)
            let shared = 0
            for (let o = 0; o < n; o++) {
                let doc = D[o * n + c]
                let dno = dn[o]
                let gain = doc < dno ? doc - dno : 0
                shared += gain
                deltas[nn[o]] += (doc < ds[o] ? doc : ds[o]) - dno - gain
            }
            for (let i = 0; i < k; i++) {
                let v = deltas[i] + shared
                if (v < bestD) {
                    bestD = v
                    bi = i
                    bc = c
                }
            }
        }
        if (bi < 0 || bestD >= -tol) { //降幅 ≤ tol 即停
            break
        }
        isMed[med[bi]] = 0
        med[bi] = bc
        isMed[bc] = 1
        ;({ nn, dn, ds } = nearestTwo(D, n, med))
    }
    let cost = 0
    for (let o = 0; o < n; o++) {
        cost += dn[o]
    }
    return { med, nn, cost, iters }
}


//pamCore, 距離方陣 D(n x n)之 BUILD + SWAP; 回傳 { med(位置 0 ~ n-1), nn(各點之中心於 med 之位置), cost, iters }
function pamCore(D, n, k, maxIter, tol) {
    let m0 = pamBuild(D, n, k)
    return pamSwap(D, n, m0, maxIter, tol)
}


//readPamOpt, PAM 之一般執行參數(K3: 給了而無效即取預設、不報錯)
function readPamOpt(rd) {
    let maxIter = rd.int('maxIter', 100000, { min: 0 }, 'a non-negative integer')
    let tol = rd.num('tol', 1e-12, { min: 0 }, 'a non-negative number')
    return { maxIter, tol }
}


/**
 * PAM(BUILD + SWAP)之 k-medoids:於 n 個點中選 k 個中心使各點至最近之中心之距離和最小(區域最佳解)
 *
 * @param {Integer} n 輸入點數，須為正整數(數字或數字字串)
 * @param {Function} funDist 輸入距離函數 funDist(i, j)，i、j 為 0 至 n-1 之相異整數(只以 i < j 呼叫，每對一次)，回傳兩點之距離；須對稱(不檢查，不對稱時結果無意義)；須為非負之有限數，否則拋錯；各點至自身之距離恆為 0
 * @param {Integer} k 輸入中心數，須為 1 至 n 之整數(數字或數字字串)
 * @param {Object} [opt={}] 輸入設定物件，須為一般物件，非一般物件視為未給
 * @param {Integer} [opt.maxIter=100000] 輸入 SWAP 之輪數上限，須為非負整數(0 為只做 BUILD)，無效者取預設
 * @param {Number} [opt.tol=1e-12] 輸入 SWAP 之停止之容許值(總距離之降幅 ≤ tol 即停)，須為非負數，無效者取預設
 * @param {Boolean} [opt.debug=false] 輸入是否於選項無效時輸出警告，須恰為 true 才生效
 * @param {Function} [opt.funLog=null] 輸入警告之輸出函數，未給則用 console.warn
 * @returns {Object} 回傳 { medoids, assign, cost, iters }：medoids 為各中心之點索引陣列(長度 k，依 BUILD 之次序、交換時就地替換)；assign 為各點所屬之中心於 medoids 之位置(0 至 k-1)之陣列(同距取位置小者)；cost 為各點至其中心之距離和；iters 為 SWAP 之交換次數
 * @throws {Error} n 無效拋 invalid n: must be a positive integer；funDist 非函數拋 invalid funDist: must be a function；k 無效拋 invalid k: must be an integer from 1 to n；funDist 之回傳非非負之有限數拋 invalid funDist(i, j): must return a non-negative finite number(i、j 為索引)；各點之距離和皆超過浮點可表示範圍拋 invalid funDist: must return distances whose sum is finite；訊息皆不含輸入值
 * @example
 *
 * let xs = [0, 1, 2, 10, 11, 12]
 * let r = pamMedoids(xs.length, (i, j) => Math.abs(xs[i] - xs[j]), 2)
 * console.log(r)
 * // => { medoids: [ 1, 4 ], assign: [ 0, 0, 0, 1, 1, 1 ], cost: 4, iters: 1 }
 *
 */
function pamMedoids(n, funDist, k, opt = {}) {
    n = checkN(n)
    checkFunDist(funDist)
    k = checkK(k, n)
    let rd = getOptReader('w-cluster pamMedoids', opt, { keys: ['maxIter', 'tol'] }) //keys: 全部業務鍵先於debug、funLog讀取(規格V11)
    let { maxIter, tol } = readPamOpt(rd)
    let ids = new Array(n)
    for (let i = 0; i < n; i++) {
        ids[i] = i
    }
    let D = distMatrixOf(ids, funDist)
    let r = pamCore(D, n, k, maxIter, tol)
    return { medoids: r.med.slice(), assign: Array.from(r.nn), cost: r.cost, iters: r.iters }
}


export { pamMedoids, pamCore, pamBuild, pamSwap, distMatrixOf, distOf, checkDist, checkN, checkFunDist, checkK, readPamOpt, MSG_SUM }
export default pamMedoids
