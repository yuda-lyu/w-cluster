/* eslint-disable no-new-wrappers */
import assert from 'assert'
import WCluster from '../src/WCluster.mjs'
import phiBitset, { phiOfCounts } from '../src/phiBitset.mjs'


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

//pearsonNaive, 逐維之皮爾森相關(兩段式: 先求均值再求離差積和; 變異為 0 者回 0), 作為對照基準(與受測之次數公式無共用)
function pearsonNaive(x, y) {
    let n = x.length
    let mx = 0
    let my = 0
    for (let i = 0; i < n; i++) {
        mx += x[i]
        my += y[i]
    }
    mx /= n
    my /= n
    let sxy = 0
    let sxx = 0
    let syy = 0
    for (let i = 0; i < n; i++) {
        sxy += (x[i] - mx) * (y[i] - my)
        sxx += (x[i] - mx) ** 2
        syy += (y[i] - my) ** 2
    }
    if (!(sxx > 0 && syy > 0)) {
        return 0
    }
    return sxy / Math.sqrt(sxx * syy)
}


describe(`phiBitset: 對照解`, function() {

    it(`已知小案例: 相同之列 0、互補之列 2、無關之列 1`, function() {
        let { data, funDist, funDistIndex, nBits } = phiBitset([[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 1, 0]])
        assert.strict.strictEqual(nBits, 4)
        assert.strict.strictEqual(funDistIndex(0, 1), 0)
        assert.strict.strictEqual(funDistIndex(0, 2), 2)
        assert.strict.strictEqual(funDistIndex(0, 3), 1)
        assert.strict.strictEqual(funDist(data[0], data[2]), 2)
    })

    it(`與逐維之皮爾森相關(兩段式)於隨機 0/1 列一致(誤差 ≤ 1e-12; 位數 1、16、31、32、33、64、100、257; 含全 0、全 1 之列)`, function() {
        let rnd = mulberry32(321)
        let nCmp = 0
        for (let D of [1, 16, 31, 32, 33, 64, 100, 257]) {
            let rows = Array.from({ length: 14 }, (_, r) => Array.from({ length: D }, () => (rnd() < [0.05, 0.3, 0.7][r % 3] ? 1 : 0)))
            rows.push(new Array(D).fill(0))
            rows.push(new Array(D).fill(1))
            let { data, funDist, funDistIndex } = phiBitset(rows)
            for (let i = 0; i < rows.length; i++) {
                for (let j = 0; j < rows.length; j++) {
                    if (i === j) {
                        continue
                    }
                    let ref = 1 - pearsonNaive(rows[i], rows[j])
                    let a = funDistIndex(i, j)
                    assert.strict.ok(Math.abs(a - ref) <= 1e-12, `D ${D} i ${i} j ${j}`)
                    assert.strict.strictEqual(funDist(data[i], data[j]), a)
                    assert.strict.strictEqual(funDistIndex(j, i), a)
                    nCmp++
                }
            }
        }
        assert.strict.ok(nCmp > 1000)
    })

    it(`phi 之算式之次序固定: (N·n11 − n1·n2) ÷ sqrt(n1·(N − n1)·n2·(N − n2)); 分母為 0 者 0`, function() {
        let N = 37
        for (let n1 = 0; n1 <= N; n1 += 3) {
            for (let n2 = 0; n2 <= N; n2 += 5) {
                for (let n11 = Math.max(0, n1 + n2 - N); n11 <= Math.min(n1, n2); n11++) {
                    let den = n1 * (N - n1) * n2 * (N - n2)
                    let want = den > 0 ? (N * n11 - n1 * n2) / Math.sqrt(den) : 0
                    assert.strict.strictEqual(phiOfCounts(N, n11, n1, n2), want)
                }
            }
        }
    })

})


describe(`phiBitset: 退化與對抗案例`, function() {

    it(`活躍度 0(全 0 之列)與全 1 之列: 與任一列(含自身)之距離皆 1`, function() {
        let { funDistIndex } = phiBitset([[0, 0, 0, 0], [1, 1, 1, 1], [1, 0, 1, 0], [0, 0, 0, 0]])
        for (let i = 0; i < 4; i++) {
            assert.strict.strictEqual(funDistIndex(0, i), 1)
            assert.strict.strictEqual(funDistIndex(1, i), 1)
        }
        assert.strict.strictEqual(funDistIndex(2, 2), 0)
    })

    it(`列長 0: 距離皆 1; 空陣列(無列): data 為 []、nBits 0、funDist 收空之打包列`, function() {
        let p = phiBitset([[], []])
        assert.strict.strictEqual(p.nBits, 0)
        assert.strict.strictEqual(p.funDistIndex(0, 1), 1)
        let q = phiBitset([])
        assert.strict.deepStrictEqual(q.data, [])
        assert.strict.strictEqual(q.nBits, 0)
        assert.strict.strictEqual(q.funDist([], []), 1)
    })

    it(`2 位之列(分母恰為 1): 互補之列 2、相同之列 0; 無 1 之列打包為 word 0`, function() {
        let { funDistIndex } = phiBitset([[1, 0], [0, 1], [1, 0]])
        assert.strict.strictEqual(funDistIndex(0, 1), 2)
        assert.strict.strictEqual(funDistIndex(0, 2), 0)
        assert.strict.deepStrictEqual(phiBitset([[0, 0], [1, 0]]).data, [[0], [1]])
        assert.strict.deepStrictEqual(phiBitset([new Array(40).fill(0)]).data, [[0, 0]])
    })

    it(`結果夾於 [0, 2](分母大於 2^53 時之捨入不使距離為負或大於 2)`, function() {
        //未夾之算式於此兩例超出 [−1, 1](先驗之, 使本案非空轉)
        let raw = (N, n11, n1, n2) => (N * n11 - n1 * n2) / Math.sqrt(n1 * (N - n1) * n2 * (N - n2))
        assert.strict.ok(raw(99488818, 97158081, 97158081, 97158081) > 1)
        assert.strict.ok(raw(57805794, 0, 9475665, 48330129) < -1)
        assert.strict.strictEqual(phiOfCounts(99488818, 97158081, 97158081, 97158081), 1)
        assert.strict.strictEqual(phiOfCounts(57805794, 0, 9475665, 48330129), -1)
        let { funDistIndex } = phiBitset([[1, 0, 1, 1, 0], [1, 0, 1, 1, 0], [0, 1, 0, 0, 1]])
        assert.strict.strictEqual(funDistIndex(0, 1), 0)
        assert.strict.strictEqual(funDistIndex(0, 2), 2)
    })

    it(`型別陣列之列、數字字串之元素與數值陣列之結果逐位相同; 第 32、33 位元之打包正確`, function() {
        let rnd = mulberry32(55)
        let rows = Array.from({ length: 6 }, () => Array.from({ length: 70 }, () => (rnd() < 0.4 ? 1 : 0)))
        rows[0][31] = 1
        rows[0][32] = 1
        let a = phiBitset(rows)
        let b = phiBitset(rows.map((r) => Uint8Array.from(r)))
        let c = phiBitset(rows.map((r) => r.map((v) => ` ${v} `)))
        assert.strict.deepStrictEqual(b.data, a.data)
        assert.strict.deepStrictEqual(c.data, a.data)
        assert.strict.strictEqual((a.data[0][0] >>> 31) & 1, 1)
        assert.strict.strictEqual(a.data[0][1] & 1, 1)
        for (let i = 0; i < 6; i++) {
            for (let j = 0; j < 6; j++) {
                assert.strict.strictEqual(b.funDistIndex(i, j), a.funDistIndex(i, j))
            }
        }
    })

    it(`經 WCluster.cluster(k-medoids, usePCA false)以 funDist 分群: 4 組型態之純度 1`, async function() {
        let rnd = mulberry32(77)
        let D = 120
        let bases = Array.from({ length: 4 }, () => Array.from({ length: D }, () => (rnd() < 0.25 ? 1 : 0)))
        let rows = []
        let truth = []
        for (let i = 0; i < 20; i++) {
            for (let g = 0; g < 4; g++) {
                let v = bases[g].slice()
                for (let f = 0; f < 5; f++) {
                    let p = Math.floor(rnd() * D)
                    v[p] = v[p] ? 0 : 1
                }
                rows.push(v)
                truth.push(g)
            }
        }
        let { data, funDist } = phiBitset(rows)
        let rc = await WCluster.cluster(data, { mode: 'k-medoids', kNumber: 4, usePCA: false, funDist })
        assert.strict.strictEqual(rc.ginds.length, 4)
        for (let g of rc.ginds) {
            assert.strict.strictEqual(new Set(g.map((i) => truth[i])).size, 1)
        }
    })

})


describe(`phiBitset: 輸入檢測(固定訊息、不回顯值)`, function() {

    let secret = 'S3cr3t-Val'
    let throwsFixed = (fn, msg) => {
        assert.throws(fn, (e) => {
            assert.strict.strictEqual(e.message, msg)
            assert.strict.ok(!e.message.includes(secret))
            return true
        })
    }

    it(`rows 須為陣列; 各列須為陣列或型別陣列且等長`, function() {
        for (let v of [null, undefined, secret, 5, {}, new Uint8Array(3)]) {
            throwsFixed(() => phiBitset(v), 'invalid rows: must be an array')
        }
        for (let v of [null, secret, 5, {}, new DataView(new ArrayBuffer(4))]) {
            throwsFixed(() => phiBitset([[0, 1], v]), 'invalid rows[1]: must be an array')
        }
        throwsFixed(() => phiBitset([[0, 1], [0, 1, 1]]), 'invalid rows[1]: must have the same length as rows[0]')
    })

    it(`元素須為 0 或 1(數字或數字字串): 布林、null、undefined、NaN、2、0.5、-1、'x'、''、包裝物件、BigInt 拒收, 訊息只帶位置`, function() {
        for (let b of [true, false, null, undefined, NaN, Infinity, 2, 0.5, -1, 'x', '', secret, new Number(1), 1n, [1], {}]) {
            throwsFixed(() => phiBitset([[1, 0, 1], [0, 1, b]]), 'invalid rows[1][2]: must be 0 or 1')
        }
    })

    it(`funDist 之引數須為同長之打包列; funDistIndex 之引數須為範圍內之整數`, function() {
        let { data, funDist, funDistIndex } = phiBitset([[1, 0], [0, 1]])
        throwsFixed(() => funDist(data[0], [0, 0]), 'invalid t2: must be a packed row of phiBitset')
        throwsFixed(() => funDist(secret, data[0]), 'invalid t1: must be a packed row of phiBitset')
        //長度不符之陣列、長度相符而非陣列者, 兩個引數皆拒
        for (let v of [[0, 0], [], { length: 1, 0: 0 }, 'x', null, undefined]) {
            throwsFixed(() => funDist(v, data[0]), 'invalid t1: must be a packed row of phiBitset')
            throwsFixed(() => funDist(data[0], v), 'invalid t2: must be a packed row of phiBitset')
        }
        for (let v of [-1, 2, 1.5, '-1', '2', '1.5', '', secret, null, undefined, true, NaN, new Number(0), 0n]) {
            throwsFixed(() => funDistIndex(v, 0), 'invalid i: must be an integer from 0 to the number of rows - 1')
            throwsFixed(() => funDistIndex(0, v), 'invalid j: must be an integer from 0 to the number of rows - 1')
        }
        //無列時任何索引皆超出範圍
        throwsFixed(() => phiBitset([]).funDistIndex(0, 0), 'invalid i: must be an integer from 0 to the number of rows - 1')
    })

    it(`funDistIndex 之索引收數字字串並轉值使用(同一般整數參數 n、k)`, function() {
        let { funDistIndex } = phiBitset([[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1]])
        assert.strict.strictEqual(funDistIndex('0', ' 2 '), 2)
        assert.strict.strictEqual(funDistIndex(' 1 ', '0'), 0)
        assert.strict.strictEqual(funDistIndex('2', 2), 0)
    })

})
