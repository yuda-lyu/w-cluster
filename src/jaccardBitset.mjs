// Jaccard 距離的位元打包(bitset) + popcount 加速版。
//
// 對「0/1 二元向量」做 k-medoids + Jaccard 分群時, 建距離矩陣為 O(n²·D)。逐維計算
// Jaccard 在高維很慢; 改用「把 D 個 0/1 位元打包成 ceil(D/32) 個 32-bit word, 以
// popcount 一次處理 32 維」, 每對距離計算可加速約一個數量級(實測高維 ~14–23x)。
//
// 用法:
//   import { jaccardBitset } from './jaccardBitset.mjs'
//   let { data, funDist } = jaccardBitset(rows)   //rows: 各列為等長 0/1 陣列(元素為 0 或 1, 數字或數字字串)
//   let rc = await WCluster.cluster(data, { mode: 'k-medoids', kNumber, usePCA: false, funDist, useMethod: 'fasterPAM' })
//   //rc.ginds 為各群所屬「原始列 index」, 與 rows 對應
//
// 注意:
//   1) 必須 usePCA:false —— 打包後的列是 word 值, 不可再做 PCA。
//   2) funDist 必須搭配「打包後的 data」使用(兩者由本函數成對產出)。
//   3) 兩列皆全 0(聯集為 0)時 Jaccard 距離視為相同(0), 與逐維版語意一致。
//   4) 位元之判定(規格 K4、K5、N2): 每個元素須為 0 或 1, 數字或數字字串皆可(如 0、1、'0'、'1'、' 1 '、'1.0'; 以 wsemi isenum 判定、Number 轉值,
//      轉換後之值才使用, 故 '0' 為 0 位元、不再因為是非空字串而被當成 1)。布林(true/false 不當 1/0)、null、undefined、NaN、其他數值(2、0.5)與
//      非數字字串('x'、'')一律拋錯, 訊息只帶位置不帶輸入值(如 invalid rows[0][2]: must be 0 or 1)。
//   5) 列之形狀(同 phiBitset): rows 非陣列拋 invalid rows: must be an array; 某列非陣列或型別陣列(如字串、null)拋 invalid rows[i]: must be an array;
//      列長與首列不同拋 invalid rows[i]: must have the same length as rows[0]。packBits(v) 只收單一列, 非陣列或型別陣列(如字串、{ length } 物件)拋 invalid v: must be an array。
//   6) rows 與各列之 length、各列、各元素皆只讀一次; 讀取時拋錯, 或 length 非合法之陣列長度或小於實際長度(Proxy 可如此回報)者視同不符(同上列各訊息), 不外露讀取所拋之訊息。


import arrLength from 'wsemi/src/arrLength.mjs'
import { arrLenOf, rowOf, numAt } from './WClusterCheckMat.mjs'


//把單一 0/1 列(長度 len, 已檢測)打包成 plain Array(每元素為一個 32-bit word), ri 為該列於 rows 之索引(僅供錯誤訊息; null 時訊息以 v 稱呼該列)。
//  元素經 numAt 以 isenum 判定、Number 轉值(K4: 檢測之值即使用之值), 非 0、1 者(含布林、null、2、0.5)皆無效。
//  用 plain Array(非 Uint32Array), 因 WCluster.cluster 之各列只收真正之 Array, 不收型別陣列。
function packRow(v, len, ri) {
    let w = new Array(Math.ceil(len / 32)).fill(0)
    for (let i = 0; i < len; i++) {
        let b = numAt(v, i)
        if (b !== 0 && b !== 1) {
            throw new Error(`invalid ${ri === null ? 'v' : `rows[${ri}]`}[${i}]: must be 0 or 1`)
        }
        if (b === 1) {
            w[i >> 5] |= (1 << (i & 31))
        }
    }
    return w
}


//把單一 0/1 陣列或型別陣列打包成 plain Array(每元素為一個 32-bit word); 元素須為 0 或 1(見注意 4、5)。
function packBits(v) {
    let len = arrLength(v)
    if (len === null) {
        throw new Error('invalid v: must be an array')
    }
    return packRow(v, len, null)
}


//32-bit popcount(SWAR); 以 >>> 確保以無號位元樣式計算。
function popcount32(x) {
    x = x >>> 0
    x = x - ((x >>> 1) & 0x55555555)
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
    x = (x + (x >>> 4)) & 0x0f0f0f0f
    return Math.imul(x, 0x01010101) >>> 24
}


//兩個「打包後列」的 Jaccard 距離 = 1 − |交集| / |聯集|; 聯集為 0(兩列皆空)視為相同(0)。
function jaccardBits(wa, wb) {
    let inter = 0
    let uni = 0
    for (let i = 0; i < wa.length; i++) {
        inter += popcount32(wa[i] & wb[i])
        uni += popcount32(wa[i] | wb[i])
    }
    return uni === 0 ? 0 : 1 - inter / uni
}


//便利函數: 輸入 0/1 列陣列, 回傳 { data:打包後列陣列, funDist:jaccardBits }, 直接餵 WCluster.cluster。
//  rows 須為陣列(可為空陣列), 各列須為陣列或型別陣列且等長, 各列之元素須為 0 或 1(數字或數字字串), 否則拋錯(見注意 4、5); 逐列檢測, 先遇到者先拋。
function jaccardBitset(rows) {
    let n = arrLenOf(rows)
    if (n === null) {
        throw new Error('invalid rows: must be an array')
    }
    let N = null
    let data = new Array(n)
    for (let r = 0; r < n; r++) {
        let { row, len } = rowOf(rows, r, N, 'rows')
        N = len
        data[r] = packRow(row, len, r)
    }
    return { data, funDist: jaccardBits }
}


export { packBits, popcount32, jaccardBits, jaccardBitset }
export default jaccardBitset
