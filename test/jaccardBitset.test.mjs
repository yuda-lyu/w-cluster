/* eslint-disable no-new-wrappers */
import assert from 'assert'
import WCluster from '../src/WCluster.mjs'
import { jaccardBitset, packBits, jaccardBits } from '../src/jaccardBitset.mjs'
import { phiBitset } from '../src/phiBitset.mjs'


//確定性PRNG(mulberry32), 使測試資料可重現
function mulberry32(a) {
    return function() {
        a |= 0
        a = a + 0x6D2B79F5 | 0
        let t = Math.imul(a ^ a >>> 15, 1 | a)
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}

//逐維Jaccard(0/1陣列), 作為對照基準
function jacNaive(a, b) {
    let inter = 0
    let uni = 0
    for (let k = 0; k < a.length; k++) {
        let x = a[k]
        let y = b[k]
        if (x & y) inter++
        if (x | y) uni++
    }
    return uni === 0 ? 0 : 1 - inter / uni
}

//產生G個分離良好的二元blob(交錯排列), 回傳{data, truth}
function genBinaryBlobs(G, m, D, active, flips, seed) {
    let rnd = mulberry32(seed)
    let bases = []
    for (let g = 0; g < G; g++) {
        let base = new Array(D).fill(0)
        let s = new Set()
        while (s.size < active) {
            s.add(Math.floor(rnd() * D))
        }
        s.forEach((i) => {
            base[i] = 1
        })
        bases.push(base)
    }
    let data = []
    let truth = []
    for (let i = 0; i < m; i++) {
        for (let g = 0; g < G; g++) {
            let v = bases[g].slice()
            for (let f = 0; f < flips; f++) {
                let p = Math.floor(rnd() * D)
                v[p] = v[p] ? 0 : 1
            }
            data.push(v)
            truth.push(g)
        }
    }
    return { data, truth }
}

//cluster purity(各分群以多數ground-truth標籤計, 全對為1)
function purity(ginds, truth) {
    let correct = 0
    for (let g of ginds) {
        let cnt = {}
        for (let i of g) {
            cnt[truth[i]] = (cnt[truth[i]] || 0) + 1
        }
        correct += Math.max(...Object.values(cnt))
    }
    return correct / truth.length
}

//flat是否恰好涵蓋0..n-1各一次
function coversAll(ginds, n) {
    let flat = ginds.flat().sort((a, b) => a - b)
    if (flat.length !== n) {
        return false
    }
    for (let i = 0; i < n; i++) {
        if (flat[i] !== i) {
            return false
        }
    }
    return true
}


describe(`jaccardBitset`, function() {

    this.timeout(60000)

    it(`jaccardBits 對已知小案例正確`, function() {
        //a=[1,1,0,0], b=[1,0,1,0] → 交集1, 聯集3 → 1-1/3
        assert.strict.strictEqual(jaccardBits(packBits([1, 1, 0, 0]), packBits([1, 0, 1, 0])), 1 - 1 / 3)
        //相同列 → 0
        assert.strict.strictEqual(jaccardBits(packBits([1, 0, 1]), packBits([1, 0, 1])), 0)
        //兩列全0(聯集0) → 視為相同 0
        assert.strict.strictEqual(jaccardBits(packBits([0, 0, 0]), packBits([0, 0, 0])), 0)
        //完全不相交 → 1
        assert.strict.strictEqual(jaccardBits(packBits([1, 0]), packBits([0, 1])), 1)
    })

    it(`jaccardBits 與逐維Jaccard對隨機二元向量數值一致(含D非32倍數)`, function() {
        let rnd = mulberry32(123)
        let allEqual = true
        for (let D of [16, 33, 50, 64, 100, 200]) {
            let rows = Array.from({ length: 12 }, () => Array.from({ length: D }, () => (rnd() < 0.3 ? 1 : 0)))
            for (let i = 0; i < rows.length; i++) {
                for (let j = i + 1; j < rows.length; j++) {
                    let a = jaccardBits(packBits(rows[i]), packBits(rows[j]))
                    let b = jacNaive(rows[i], rows[j])
                    if (Math.abs(a - b) > 1e-12) {
                        allEqual = false
                    }
                }
            }
        }
        assert.strict.strictEqual(allEqual, true)
    })

    it(`經 WCluster.cluster: helper(fasterPAM) ginds 與逐維版完全相同`, async function() {
        let { data: rows } = genBinaryBlobs(6, 40, 300, 45, 6, 42)
        let rNaive = await WCluster.cluster(rows, { mode: 'k-medoids', kNumber: 6, usePCA: false, funDist: jacNaive, useMethod: 'fasterPAM' })
        let { data, funDist } = jaccardBitset(rows)
        let rBits = await WCluster.cluster(data, { mode: 'k-medoids', kNumber: 6, usePCA: false, funDist, useMethod: 'fasterPAM' })
        assert.strict.deepStrictEqual(rBits.ginds, rNaive.ginds)
    })

    it(`helper 在分離良好的二元blob上 purity=1 且涵蓋全部 index`, async function() {
        let G = 6
        let m = 40
        let n = G * m
        let { data: rows, truth } = genBinaryBlobs(G, m, 300, 45, 6, 42)
        let { data, funDist } = jaccardBitset(rows)
        let r = await WCluster.cluster(data, { mode: 'k-medoids', kNumber: G, usePCA: false, funDist, useMethod: 'fasterPAM' })
        assert.strict.strictEqual(coversAll(r.ginds, n), true)
        assert.strict.strictEqual(purity(r.ginds, truth), 1)
    })

})


//位元之判定(跨套件規格〈輸入參數之檢測機制〉K4、K5、N2): 元素須為0或1(數字或數字字串, isenum判定、Number轉值); 布林、null、其他數值、非數字字串拋錯, 訊息只帶位置不帶輸入值(K9)
describe(`jaccardBitset: 位元之判定(K4、K5、N2)`, function() {

    this.timeout(60000)

    it(`CL6: 字串'0'為0位元、'1'為1位元: [['0','1'],['1','0']] 兩列打包後與數值版相同, 距離為1(原為0)`, function() {
        let a = jaccardBitset([['0', '1'], ['1', '0']])
        let b = jaccardBitset([[0, 1], [1, 0]])
        assert.strict.deepStrictEqual(a.data, b.data)
        assert.strict.strictEqual(a.funDist(a.data[0], a.data[1]), 1)
        assert.strict.strictEqual(b.funDist(b.data[0], b.data[1]), 1)
        //'0'不得被當成1(非空字串為真值之舊判法)
        assert.strict.deepStrictEqual(packBits(['0', '0', '0']), [0])
        assert.strict.deepStrictEqual(packBits(['1', '1', '1']), [7])
    })

    it(`CL6: 數字字串(含前後空白、小數點與科學記號寫法)轉為數字判定, 與數值版逐位相同(含D非32倍數之多word列)`, function() {
        let rnd = mulberry32(2024)
        let forms = [(b) => String(b), (b) => ` ${b} `, (b) => `${b}.0`, (b) => (b === 0 ? '0e0' : '1e0'), (b) => (b === 0 ? '+0' : '+1'), (b) => (b === 0 ? '-0' : '1')]
        for (let D of [5, 32, 33, 70]) {
            let rowsN = Array.from({ length: 9 }, () => Array.from({ length: D }, () => (rnd() < 0.4 ? 1 : 0)))
            let rowsS = rowsN.map((r, i) => r.map((b, j) => forms[(i + j) % forms.length](b)))
            assert.ok(rowsS.every((r) => r.every((x) => typeof x === 'string')))
            let a = jaccardBitset(rowsS)
            let b = jaccardBitset(rowsN)
            assert.strict.deepStrictEqual(a.data, b.data, `D=${D}`)
        }
    })

    it(`CL6: 字串位元之分群結果與數值位元之分群結果相同(經 WCluster.cluster, fasterPAM)`, async function() {
        let { data: rows } = genBinaryBlobs(4, 20, 120, 30, 5, 7)
        let rowsS = rows.map((r, i) => r.map((b) => (i % 2 === 0 ? String(b) : ` ${b} `)))
        let a = jaccardBitset(rowsS)
        let b = jaccardBitset(rows)
        let ra = await WCluster.cluster(a.data, { mode: 'k-medoids', kNumber: 4, usePCA: false, funDist: a.funDist, useMethod: 'fasterPAM' })
        let rb = await WCluster.cluster(b.data, { mode: 'k-medoids', kNumber: 4, usePCA: false, funDist: b.funDist, useMethod: 'fasterPAM' })
        assert.strict.deepStrictEqual(ra.ginds, rb.ginds)
    })

    it(`K5/N2: 布林、null、undefined、NaN、Infinity、2、0.5、-1、非數字字串、十六進位字串、包裝物件、BigInt、陣列、物件皆拋錯, 訊息固定帶位置而不回顯輸入值`, function() {
        let bad = [true, false, null, undefined, NaN, Infinity, 2, 0.5, -1, '2', '0.5', 'x', '', ' ', '-', 'NP', '0x1', 'Infinity', '1e400', '1e-400', '4.9e-325', '01x', new Number(1), new String('1'), 1n, [], [1], {}, () => 1, Symbol('s')]
        for (let b of bad) {
            let label = typeof b === 'symbol' ? 'symbol' : (typeof b === 'bigint' ? 'bigint' : (b === undefined ? 'undefined' : (typeof b === 'function' ? 'function' : JSON.stringify(b) + ':' + typeof b)))
            let msg = null
            try {
                jaccardBitset([[1, 0, 1], [0, 1, 1], [1, 1, 0], [0, 0, b]])
            }
            catch (err) {
                msg = err.message
            }
            assert.ok(msg === 'invalid rows[3][2]: must be 0 or 1', `${label}: 訊息為${msg}`)
            //packBits直接呼叫: 以v稱呼該列
            let msg2 = null
            try {
                packBits([0, b])
            }
            catch (err) {
                msg2 = err.message
            }
            assert.ok(msg2 === 'invalid v[1]: must be 0 or 1', `${label}: packBits訊息為${msg2}`)
        }
        //不回顯輸入值(K9)
        let secret = 'SECRET-xyz-123'
        let msg3 = null
        try {
            jaccardBitset([[0, 1], [secret, 1]])
        }
        catch (err) {
            msg3 = err.message
        }
        assert.ok(msg3 === 'invalid rows[1][0]: must be 0 or 1' && !msg3.includes('SECRET'))
    })

    it(`有效之數值位元(0、1、-0)之打包與改前相同; 全為0/1之列不拋錯`, function() {
        assert.strict.deepStrictEqual(packBits([1, 1, 0, 0, -0, 1]), [1 | 2 | 32])
        //第32個位元(索引31)為1時word為負之32位元樣式(與改前相同)
        let v = new Array(33).fill(0)
        v[31] = 1
        v[32] = 1
        assert.strict.deepStrictEqual(packBits(v), [(1 << 31), 1])
        assert.strict.deepStrictEqual(jaccardBitset([]).data, [])
    })

    it(`打包後之word數為位元數除以32進位: 0位元為空陣列, 32位元恰1個, 33位元2個`, function() {
        for (let [len, n] of [[0, 0], [1, 1], [31, 1], [32, 1], [33, 2], [64, 2], [65, 3]]) {
            let v = new Array(len).fill(1)
            assert.strict.strictEqual(packBits(v).length, n, `${len}`)
            assert.strict.strictEqual(jaccardBitset([v]).data[0].length, n, `${len}`)
            assert.strict.strictEqual(phiBitset([v]).data[0].length, n, `${len}`)
        }
    })

})


//列之形狀(比照phiBitset): rows須為陣列, 各列須為陣列或型別陣列且等長, 否則拋錯; 訊息只帶位置不帶輸入值(K9), 與phiBitset同一形狀
describe(`jaccardBitset: 列之形狀(比照phiBitset)`, function() {

    function msgOf(fn, rows) {
        try {
            fn(rows)
            return null
        }
        catch (err) {
            return err.message
        }
    }

    let isSame = (rows, want, label) => {
        assert.strict.strictEqual(msgOf(jaccardBitset, rows), want, `jaccardBitset ${label}`)
        assert.strict.strictEqual(msgOf(phiBitset, rows), want, `phiBitset ${label}`)
    }

    it(`rows非陣列拋 invalid rows: must be an array`, function() {
        for (let [label, v] of [['null', null], ['undefined', undefined], ['數字', 123], ['字串', '0101'], ['物件', {}], ['類陣列物件', { length: 1, 0: [1, 0], map: () => [] }], ['型別陣列', Uint8Array.from([1, 0])], ['Set', new Set([[1, 0]])]]) {
            isSame(v, 'invalid rows: must be an array', label)
        }
    })

    it(`某列非陣列或型別陣列拋 invalid rows[i]: must be an array(含字串列、類陣列物件、稀疏缺列)`, function() {
        for (let [label, v] of [['null', null], ['undefined', undefined], ['字串', '010'], ['數字', 5], ['類陣列物件', { length: 3, 0: 1, 1: 0, 2: 1 }], ['DataView', new DataView(new ArrayBuffer(3))]]) {
            isSame([[1, 0, 1], v], 'invalid rows[1]: must be an array', label)
            isSame([v, [1, 0, 1]], 'invalid rows[0]: must be an array', label)
        }
        // eslint-disable-next-line no-sparse-arrays -- 測試缺列
        isSame([[1, 0], , [1, 1]], 'invalid rows[1]: must be an array', '稀疏')
    })

    it(`列長不一拋 invalid rows[i]: must have the same length as rows[0](打包後之word數相同者亦然, 不靜默當0補足)`, function() {
        isSame([[1, 0, 1], [1, 0]], 'invalid rows[1]: must have the same length as rows[0]', '較短')
        isSame([[1, 0], [1, 1], [1, 0, 1]], 'invalid rows[2]: must have the same length as rows[0]', '較長')
        isSame([[], [1]], 'invalid rows[1]: must have the same length as rows[0]', '首列為空')
        isSame([new Array(33).fill(1), [1]], 'invalid rows[1]: must have the same length as rows[0]', 'word數不同')
    })

    it(`逐列檢測(先遇到者先拋): 前列之位元無效先於後列之形狀不符, 同phiBitset`, function() {
        isSame([[1, 2], [1]], 'invalid rows[0][1]: must be 0 or 1', '首列位元無效')
        isSame([[1, 0], [1], [1, 2]], 'invalid rows[1]: must have the same length as rows[0]', '次列列長不符')
    })

    it(`有效輸入不變: 一般陣列與型別陣列(可混用)所得之打包列相同; 各列皆為空陣列者照收`, function() {
        let a = jaccardBitset([[1, 0, 1], [0, 1, 1]])
        for (let T of [Uint8Array, Int32Array, Float64Array]) {
            assert.strict.deepStrictEqual(jaccardBitset([T.from([1, 0, 1]), [0, 1, 1]]).data, a.data)
        }
        assert.strict.deepStrictEqual(a.data, [[5], [6]])
        assert.strict.deepStrictEqual(jaccardBitset([[], []]).data, [[], []])
        assert.strict.strictEqual(jaccardBitset([[1, 0]]).funDist, jaccardBits)
    })

})
