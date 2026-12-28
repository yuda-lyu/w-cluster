// phi 相關(兩個 0/1 向量之皮爾森相關)之位元打包(bitset) + popcount 版, 與其距離 1 − phi; 供 k-medoids(pamMedoids、claraMedoids、WCluster.cluster)用。
//
// 對「0/1 二元向量」以「同時為 1」「各自為 1」之次數衡量兩列是否同步(活躍度校正之相關):
//   n11 = 兩列同時為 1 之位數, n1、n2 = 各列為 1 之位數, N = 位數
//   phi = (N·n11 − n1·n2) ÷ sqrt(n1·(N − n1)·n2·(N − n2))   (即兩列之皮爾森相關; 與 Jaccard〔jaccardBitset〕不同: 兩列皆常為 1 者不因此相近)
//   距離 = 1 − phi(0 ~ 2)
// 與 jaccardBitset 同類(同一位元打包、同一 popcount), 故置於本套件(跨套件規格〈函數歸屬與數值計算來源〉一)。
//
// 用法:
//   import phiBitset from './phiBitset.mjs'
//   let { data, funDist, funDistIndex, nBits } = phiBitset(rows)   //rows: 各列為等長之 0/1 陣列(或型別陣列)
//   let rc = await WCluster.cluster(data, { mode: 'k-medoids', kNumber, usePCA: false, funDist })   //funDist(t1, t2) 收打包後之列
//   let r = claraMedoids(rows.length, funDistIndex, k, { seed: 1 })                                 //funDistIndex(i, j) 收列之索引(各列之 1 之位數已預先算好)
//
// 注意:
//   1) 某列全為 0 或全為 1(變異為 0)時相關無定義: phi 記為 0(視為不相關), 距離為 1 —— 兩列相同亦然(同一列與自身之距離由使用端以索引判定, claraMedoids、pamMedoids 之對角恆為 0)。
//   2) phi 之算式之各項皆為整數: N·n11 − n1·n2 於 N ≤ 2^26 時恰為整數; 分母之乘積大於 2^53 時有捨入, 結果夾於 [−1, 1](距離夾於 [0, 2])。
//      同因, 位數約 2 萬以上時, 內容相同之兩列之距離可能為 1.1e-16 而非恰 0(位數以下者恰為 0)。
//   3) 位元之判定同 jaccardBitset: 元素須為 0 或 1(數字或數字字串, 以 wsemi isenum 判定、Number 轉值), 其餘(布林、null、NaN、2、0.5、'x')拋錯, 訊息只帶位置不帶輸入值。
//   4) data 為本函數內部使用之同一份打包列(不另複製), 供作 WCluster.cluster 之 data 與 funDist 之引數, 使用端不應改動: funDistIndex 用預先算好之各列 1 之位數, 改動 data 後 funDist 與 funDistIndex 之結果皆不保證(兩者亦可能不同)。


import isenum from 'wsemi/src/isenum.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import isArrOrTypedArr from 'wsemi/src/isArrOrTypedArr.mjs'
import { popcount32 } from './jaccardBitset.mjs'


//phiOfCounts, 由次數求 phi(分母為 0 者 0; 夾於 [−1, 1]); 算式之次序固定(改次序即改末位, 使用端既有之分群結果依此次序)
function phiOfCounts(N, n11, n1, n2) {
    let den = n1 * (N - n1) * n2 * (N - n2)
    if (!(den > 0)) {
        return 0
    }
    let phi = (N * n11 - n1 * n2) / Math.sqrt(den)
    return phi > 1 ? 1 : (phi < -1 ? -1 : phi)
}


/**
 * 0/1 列之 phi 相關之距離(1 − phi)之位元打包版
 *
 * @param {Array} rows 輸入列之陣列，各列為等長之0/1陣列或型別陣列(元素為0或1之數字或數字字串，以wsemi isenum判定、Number轉值)；可為空陣列(無列)；列長可為0(各列之phi皆無定義，距離皆為1)
 * @returns {Object} 回傳 { data, nBits, funDist, funDistIndex }：data為各列打包後之陣列(每元素為一個32位元之word，plain Array，可直接作為WCluster.cluster之data且須搭配usePCA為false)，供funDist使用，不應改動(改動後funDist與funDistIndex之結果皆不保證)；nBits為列長；funDist(t1, t2)收兩個打包後之列(須為data之元素或同長之word陣列)回傳距離；funDistIndex(i, j)收兩列之索引(0至列數-1之整數，數字或數字字串)回傳距離(各列之1之位數已預先算好，較快)；距離 = 1 − phi，phi = (N·n11 − n1·n2) ÷ sqrt(n1·(N − n1)·n2·(N − n2))，某列全為0或全為1者phi記為0(距離1)，結果夾於[0, 2]
 * @throws {Error} rows非陣列拋invalid rows: must be an array；某列非陣列或型別陣列拋invalid rows[i]: must be an array；列長不一拋invalid rows[i]: must have the same length as rows[0]；元素非0或1拋invalid rows[i][j]: must be 0 or 1；funDist之引數非同長之陣列拋invalid t1: must be a packed row of phiBitset(t2同)；funDistIndex之引數非範圍內之整數拋invalid i: must be an integer from 0 to the number of rows - 1(j同)；訊息皆不含輸入值
 * @example
 *
 * let { data, funDist, funDistIndex } = phiBitset([[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 1, 0]])
 * console.log(funDistIndex(0, 1))
 * // => 0
 * console.log(funDistIndex(0, 2))
 * // => 2
 * console.log(funDistIndex(0, 3))
 * // => 1
 * console.log(funDist(data[0], data[2]))
 * // => 2
 *
 */
function phiBitset(rows) {
    if (!Array.isArray(rows)) {
        throw new Error('invalid rows: must be an array')
    }
    let n = rows.length
    let N = 0
    let data = new Array(n)
    let pop = new Int32Array(n)
    for (let r = 0; r < n; r++) {
        let v = rows[r]
        if (!isArrOrTypedArr(v)) {
            throw new Error(`invalid rows[${r}]: must be an array`)
        }
        if (r === 0) {
            N = v.length
        }
        else if (v.length !== N) {
            throw new Error(`invalid rows[${r}]: must have the same length as rows[0]`)
        }
        let w = new Array(Math.ceil(N / 32)).fill(0)
        let c = 0
        for (let i = 0; i < N; i++) {
            let x = v[i]
            let b = isenum(x) ? Number(x) : NaN
            if (b !== 0 && b !== 1) {
                throw new Error(`invalid rows[${r}][${i}]: must be 0 or 1`)
            }
            if (b === 1) {
                w[i >> 5] |= (1 << (i & 31))
                c++
            }
        }
        data[r] = w
        pop[r] = c
    }
    let W = Math.ceil(N / 32)

    //funDist, 打包後之兩列(各自計 1 之位數)
    let funDist = (t1, t2) => {
        if (!Array.isArray(t1) || t1.length !== W) {
            throw new Error('invalid t1: must be a packed row of phiBitset')
        }
        if (!Array.isArray(t2) || t2.length !== W) {
            throw new Error('invalid t2: must be a packed row of phiBitset')
        }
        let n11 = 0
        let n1 = 0
        let n2 = 0
        for (let k = 0; k < W; k++) {
            n11 += popcount32(t1[k] & t2[k])
            n1 += popcount32(t1[k])
            n2 += popcount32(t2[k])
        }
        return 1 - phiOfCounts(N, n11, n1, n2)
    }

    //idxOf, 列索引: 0 至列數-1 之整數(數字或數字字串, 轉值後使用); 數字不經 iseint(距離函數為分群之熱路徑)
    //  範圍自行判斷, 不交給 iseint 之 min/max: 無列時 max 為 -1 < min, iseint 對空範圍之 min/max 視為未給
    let idxOf = (v, name) => {
        let x = typeof v === 'number' ? v : (iseint(v) ? Number(v) : NaN)
        if (!(Number.isInteger(x) && x >= 0 && x < n)) {
            throw new Error(`invalid ${name}: must be an integer from 0 to the number of rows - 1`)
        }
        return x
    }

    //funDistIndex, 兩列之索引(1 之位數已預先算好)
    let funDistIndex = (vi, vj) => {
        let i = idxOf(vi, 'i')
        let j = idxOf(vj, 'j')
        let a = data[i]
        let b = data[j]
        let n11 = 0
        for (let k = 0; k < W; k++) {
            n11 += popcount32(a[k] & b[k])
        }
        return 1 - phiOfCounts(N, n11, pop[i], pop[j])
    }

    return { data, nBits: N, funDist, funDistIndex }
}


export { phiBitset, phiOfCounts }
export default phiBitset
